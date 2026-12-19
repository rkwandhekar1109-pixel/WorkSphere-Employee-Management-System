const Employee = require('../models/Employee');
const SalaryStructure = require('../models/SalaryStructure');
const Payroll = require('../models/Payroll');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { escapeRegex, normalizeToUTCDate } = require('../utils/dateUtils');
const { formatDDMMYYYY } = require('../utils/scheduleUtils');
const { generatePayslipPdfBuffer, MONTH_NAMES } = require('../utils/payslipPdf');

const csvCell = (val) => {
  let str = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
};

// @desc    List all employees with their configured salary structure (Admin/HR only)
// @route   GET /api/payroll/salaries
// @access  Private/Admin
const listEmployeeSalaries = asyncHandler(async (req, res) => {
  const { search = '', department = '' } = req.query;

  const empQuery = {};
  if (department && department.trim()) {
    if (!/^[a-fA-F0-9]{24}$/.test(department.trim())) {
      throw new ApiError(400, 'Invalid department filter ID.');
    }
    empQuery.department = department.trim();
  }
  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    empQuery.$or = [{ fullName: rx }, { employeeId: rx }, { email: rx }, { designation: rx }];
  }

  const [employees, salaries] = await Promise.all([
    Employee.find(empQuery)
      .populate('department', 'name code')
      .select('employeeId fullName email designation department employmentStatus avatarUrl')
      .sort({ employeeId: 1 })
      .lean(),
    SalaryStructure.find().populate('updatedBy', 'name email').lean(),
  ]);

  const salaryMap = new Map(salaries.map((s) => [s.employee.toString(), s]));

  const items = employees.map((emp) => ({
    employee: emp,
    salary: salaryMap.get(emp._id.toString()) || null,
  }));

  const configured = items.filter((i) => i.salary);
  const totalMonthlyNet = configured.reduce((sum, i) => sum + (i.salary.netSalary || 0), 0);
  const totalMonthlyGross = configured.reduce((sum, i) => sum + (i.salary.grossSalary || 0), 0);

  return sendSuccess(res, 200, 'Employee salary list retrieved.', {
    items,
    summary: {
      totalEmployees: items.length,
      configuredCount: configured.length,
      unconfiguredCount: items.length - configured.length,
      totalMonthlyGross: Math.round(totalMonthlyGross * 100) / 100,
      totalMonthlyNet: Math.round(totalMonthlyNet * 100) / 100,
    },
  });
});

// @desc    Get single employee salary structure & revision history (Admin/HR only)
// @route   GET /api/payroll/salaries/:employeeId
// @access  Private/Admin
const getEmployeeSalary = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.employeeId)
    .populate('department', 'name code')
    .select('employeeId fullName email designation department employmentStatus avatarUrl');

  if (!employee) {
    throw new ApiError(404, 'Employee not found.');
  }

  const salary = await SalaryStructure.findOne({ employee: employee._id })
    .populate('updatedBy', 'name email')
    .lean();

  return sendSuccess(res, 200, 'Employee salary retrieved.', {
    employee,
    salary: salary || null,
  });
});

// @desc    Create or update an employee's salary structure & record revision history (Admin/HR only)
// @route   PUT /api/payroll/salaries/:employeeId
// @access  Private/Admin
const upsertEmployeeSalary = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.employeeId).populate('department', 'name code');
  if (!employee) {
    throw new ApiError(404, 'Employee not found.');
  }

  const basicSalary = Number(req.body.basicSalary);
  const hra = Number(req.body.hra || 0);
  const otherAllowances = Number(req.body.otherAllowances || 0);
  const bonus = Number(req.body.bonus || 0);
  const deductions = Number(req.body.deductions || 0);
  const effectiveDate = normalizeToUTCDate(req.body.effectiveDate);
  const remarks = (req.body.remarks || '').trim();

  if (!effectiveDate) {
    throw new ApiError(400, 'Invalid effective date.');
  }

  const grossSalary = Math.round((basicSalary + hra + otherAllowances + bonus) * 100) / 100;
  const netSalary = Math.round((grossSalary - deductions) * 100) / 100;

  if (netSalary < 0) {
    throw new ApiError(400, 'Total deductions cannot exceed gross salary.');
  }

  const revisionEntry = {
    basicSalary,
    hra,
    otherAllowances,
    bonus,
    deductions,
    grossSalary,
    netSalary,
    effectiveDate,
    remarks,
    updatedBy: req.user._id,
    updatedByName: req.user.name,
    revisedAt: new Date(),
  };

  let salary = await SalaryStructure.findOne({ employee: employee._id });
  const isNew = !salary;

  if (!salary) {
    salary = await SalaryStructure.create({
      employee: employee._id,
      basicSalary,
      hra,
      otherAllowances,
      bonus,
      deductions,
      grossSalary,
      netSalary,
      effectiveDate,
      remarks,
      updatedBy: req.user._id,
      revisions: [revisionEntry],
    });
  } else {
    salary.basicSalary = basicSalary;
    salary.hra = hra;
    salary.otherAllowances = otherAllowances;
    salary.bonus = bonus;
    salary.deductions = deductions;
    salary.grossSalary = grossSalary;
    salary.netSalary = netSalary;
    salary.effectiveDate = effectiveDate;
    salary.remarks = remarks;
    salary.updatedBy = req.user._id;
    salary.revisions.unshift(revisionEntry);
    await salary.save();
  }

  return sendSuccess(
    res,
    isNew ? 201 : 200,
    isNew ? 'Salary structure created successfully.' : 'Salary structure updated and revision recorded.',
    { employee, salary }
  );
});

// @desc    Generate monthly payroll for one employee or all employees with configured salary (Admin/HR only)
// @route   POST /api/payroll/generate
// @access  Private/Admin
const generatePayroll = asyncHandler(async (req, res) => {
  const month = Number(req.body.month);
  const year = Number(req.body.year);
  const mode = req.body.mode || 'single';
  const remarks = (req.body.remarks || '').trim();

  if (mode === 'single') {
    const employee = await Employee.findById(req.body.employeeId).populate('department', 'name code');
    if (!employee) {
      throw new ApiError(404, 'Employee not found.');
    }

    const salary = await SalaryStructure.findOne({ employee: employee._id });
    if (!salary) {
      throw new ApiError(
        400,
        `No salary structure configured for ${employee.fullName}. Please configure their salary first.`
      );
    }

    const existing = await Payroll.findOne({ employee: employee._id, month, year });
    if (existing) {
      throw new ApiError(
        409,
        `Payroll for ${employee.fullName} (${MONTH_NAMES[month - 1]} ${year}) has already been generated.`
      );
    }

    let created;
    try {
      created = await Payroll.create({
        employee: employee._id,
        department: employee.department?._id || null,
        month,
        year,
        basicSalary: salary.basicSalary,
        hra: salary.hra,
        otherAllowances: salary.otherAllowances,
        bonus: salary.bonus,
        deductions: salary.deductions,
        grossSalary: salary.grossSalary,
        netPayableSalary: salary.netSalary,
        status: 'Pending',
        remarks,
        generatedBy: req.user._id,
        auditHistory: [
          {
            action: 'Payroll Generated',
            status: 'Pending',
            note: remarks || `Generated for ${MONTH_NAMES[month - 1]} ${year}`,
            actor: req.user._id,
            actorName: req.user.name,
          },
        ],
      });
    } catch (err) {
      if (err.code === 11000) {
        throw new ApiError(
          409,
          `Payroll for ${employee.fullName} (${MONTH_NAMES[month - 1]} ${year}) has already been generated.`
        );
      }
      throw err;
    }

    const populated = await Payroll.findById(created._id)
      .populate('employee', 'employeeId fullName email designation avatarUrl')
      .populate('department', 'name code');

    return sendSuccess(res, 201, 'Monthly payroll generated successfully.', populated);
  }

  // Bulk generation for all active/configured employees
  const salaries = await SalaryStructure.find().lean();
  if (salaries.length === 0) {
    throw new ApiError(400, 'No employees have a configured salary structure yet.');
  }

  const salaryEmpIds = salaries.map((s) => s.employee);
  const [employees, existingPayrolls] = await Promise.all([
    Employee.find({ _id: { $in: salaryEmpIds }, employmentStatus: { $ne: 'Inactive' } })
      .select('_id employeeId fullName department')
      .lean(),
    Payroll.find({ month, year }).select('employee').lean(),
  ]);

  const existingSet = new Set(existingPayrolls.map((p) => p.employee.toString()));
  const salaryByEmp = new Map(salaries.map((s) => [s.employee.toString(), s]));

  const createdRecords = [];
  const skippedEmployees = [];

  for (const emp of employees) {
    const empIdStr = emp._id.toString();
    if (existingSet.has(empIdStr)) {
      skippedEmployees.push({ employeeId: emp.employeeId, fullName: emp.fullName, reason: 'Already generated' });
      continue;
    }
    const sal = salaryByEmp.get(empIdStr);
    if (!sal) continue;

    try {
      const doc = await Payroll.create({
        employee: emp._id,
        department: emp.department || null,
        month,
        year,
        basicSalary: sal.basicSalary,
        hra: sal.hra,
        otherAllowances: sal.otherAllowances,
        bonus: sal.bonus,
        deductions: sal.deductions,
        grossSalary: sal.grossSalary,
        netPayableSalary: sal.netSalary,
        status: 'Pending',
        remarks,
        generatedBy: req.user._id,
        auditHistory: [
          {
            action: 'Bulk Payroll Generated',
            status: 'Pending',
            note: remarks || `Generated for ${MONTH_NAMES[month - 1]} ${year}`,
            actor: req.user._id,
            actorName: req.user.name,
          },
        ],
      });
      createdRecords.push(doc._id);
    } catch (err) {
      if (err.code === 11000) {
        skippedEmployees.push({ employeeId: emp.employeeId, fullName: emp.fullName, reason: 'Duplicate prevented' });
      } else {
        throw err;
      }
    }
  }

  return sendSuccess(
    res,
    createdRecords.length > 0 ? 201 : 200,
    `Payroll generation complete: ${createdRecords.length} created, ${skippedEmployees.length} skipped.`,
    {
      month,
      year,
      createdCount: createdRecords.length,
      skippedCount: skippedEmployees.length,
      skippedEmployees,
    }
  );
});

// @desc    List monthly payroll records with filters (Admin/HR only)
// @route   GET /api/payroll/records
// @access  Private/Admin
const listPayrollRecords = asyncHandler(async (req, res) => {
  const { month = '', year = '', department = '', employee = '', status = '', search = '' } = req.query;

  const query = {};
  if (month) query.month = Number(month);
  if (year) query.year = Number(year);
  if (status && ['Pending', 'Processed', 'Paid'].includes(status.trim())) {
    query.status = status.trim();
  }
  if (department && department.trim()) {
    if (!/^[a-fA-F0-9]{24}$/.test(department.trim())) {
      throw new ApiError(400, 'Invalid department filter ID.');
    }
    query.department = department.trim();
  }
  if (employee && employee.trim()) {
    if (!/^[a-fA-F0-9]{24}$/.test(employee.trim())) {
      throw new ApiError(400, 'Invalid employee filter ID.');
    }
    query.employee = employee.trim();
  }

  let items = await Payroll.find(query)
    .populate('employee', 'employeeId fullName email designation avatarUrl')
    .populate('department', 'name code')
    .populate('generatedBy', 'name')
    .populate('paidBy', 'name')
    .sort({ year: -1, month: -1, createdAt: -1 })
    .lean();

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    items = items.filter(
      (r) =>
        (r.employee?.fullName || '').toLowerCase().includes(q) ||
        (r.employee?.employeeId || '').toLowerCase().includes(q) ||
        (r.paymentReference || '').toLowerCase().includes(q)
    );
  }

  const summary = items.reduce(
    (acc, r) => {
      acc.count += 1;
      acc.totalGross += r.grossSalary || 0;
      acc.totalDeductions += r.deductions || 0;
      acc.totalNetPayable += r.netPayableSalary || 0;
      if (r.status === 'Pending') acc.pendingCount += 1;
      if (r.status === 'Processed') acc.processedCount += 1;
      if (r.status === 'Paid') acc.paidCount += 1;
      return acc;
    },
    {
      count: 0,
      totalGross: 0,
      totalDeductions: 0,
      totalNetPayable: 0,
      pendingCount: 0,
      processedCount: 0,
      paidCount: 0,
    }
  );

  return sendSuccess(res, 200, 'Payroll records retrieved.', {
    items,
    summary,
  });
});

// @desc    Update payroll status (Pending -> Processed -> Paid) & record payment details (Admin/HR only)
// @route   PATCH /api/payroll/records/:id/status
// @access  Private/Admin
const updatePayrollStatus = asyncHandler(async (req, res) => {
  const payroll = await Payroll.findById(req.params.id);
  if (!payroll) {
    throw new ApiError(404, 'Payroll record not found.');
  }

  const { status, paymentDate, paymentReference = '', remarks = '' } = req.body;
  const now = new Date();

  if (status === 'Paid') {
    const parsedPayDate = paymentDate ? normalizeToUTCDate(paymentDate) : normalizeToUTCDate(now);
    if (!parsedPayDate) {
      throw new ApiError(400, 'Invalid payment date.');
    }
    if (!String(paymentReference).trim()) {
      throw new ApiError(400, 'Payment reference is required when marking payroll as Paid.');
    }
    payroll.paymentDate = parsedPayDate;
    payroll.paymentReference = String(paymentReference).trim();
    payroll.paidBy = req.user._id;
    payroll.paidAt = now;
    if (!payroll.processedAt) {
      payroll.processedBy = req.user._id;
      payroll.processedAt = now;
    }
  } else if (status === 'Processed') {
    payroll.processedBy = req.user._id;
    payroll.processedAt = now;
  }

  payroll.status = status;
  if (remarks) payroll.remarks = String(remarks).trim();
  payroll.auditHistory.unshift({
    action: `Status updated to ${status}`,
    status,
    note:
      status === 'Paid'
        ? `Ref: ${payroll.paymentReference}`
        : remarks || `Marked ${status}`,
    actor: req.user._id,
    actorName: req.user.name,
    timestamp: now,
  });

  await payroll.save();

  const updated = await Payroll.findById(payroll._id)
    .populate('employee', 'employeeId fullName email designation avatarUrl')
    .populate('department', 'name code');

  return sendSuccess(res, 200, `Payroll status updated to ${status}.`, updated);
});

// @desc    Payroll analytics & reports (Monthly summary, total & department-wise expense, employee history)
// @route   GET /api/payroll/reports
// @access  Private/Admin
const getPayrollReports = asyncHandler(async (req, res) => {
  const { month = '', year = '', department = '' } = req.query;

  const match = {};
  if (month) match.month = Number(month);
  if (year) match.year = Number(year);
  if (department && department.trim()) {
    if (!/^[a-fA-F0-9]{24}$/.test(department.trim())) {
      throw new ApiError(400, 'Invalid department filter ID.');
    }
    match.department = department.trim();
  }

  const records = await Payroll.find(match)
    .populate('employee', 'employeeId fullName email designation')
    .populate('department', 'name code')
    .sort({ year: -1, month: -1 })
    .lean();

  let totalGross = 0;
  let totalDeductions = 0;
  let totalNetPayable = 0;
  const byDept = new Map();
  const byMonth = new Map();
  const byEmployee = new Map();

  for (const r of records) {
    totalGross += r.grossSalary || 0;
    totalDeductions += r.deductions || 0;
    totalNetPayable += r.netPayableSalary || 0;

    const deptKey = r.department?._id?.toString() || 'unassigned';
    if (!byDept.has(deptKey)) {
      byDept.set(deptKey, {
        departmentId: deptKey,
        departmentName: r.department?.name || 'Unassigned',
        employeePayrolls: 0,
        totalGross: 0,
        totalDeductions: 0,
        totalNetPayable: 0,
      });
    }
    const dEntry = byDept.get(deptKey);
    dEntry.employeePayrolls += 1;
    dEntry.totalGross += r.grossSalary || 0;
    dEntry.totalDeductions += r.deductions || 0;
    dEntry.totalNetPayable += r.netPayableSalary || 0;

    const mKey = `${r.year}-${String(r.month).padStart(2, '0')}`;
    if (!byMonth.has(mKey)) {
      byMonth.set(mKey, {
        periodKey: mKey,
        month: r.month,
        year: r.year,
        label: `${MONTH_NAMES[r.month - 1]} ${r.year}`,
        count: 0,
        totalGross: 0,
        totalDeductions: 0,
        totalNetPayable: 0,
        paidCount: 0,
      });
    }
    const mEntry = byMonth.get(mKey);
    mEntry.count += 1;
    mEntry.totalGross += r.grossSalary || 0;
    mEntry.totalDeductions += r.deductions || 0;
    mEntry.totalNetPayable += r.netPayableSalary || 0;
    if (r.status === 'Paid') mEntry.paidCount += 1;

    const empKey = r.employee?._id?.toString() || 'unknown';
    if (!byEmployee.has(empKey)) {
      byEmployee.set(empKey, {
        employeeId: r.employee?.employeeId || '—',
        fullName: r.employee?.fullName || 'Unknown',
        departmentName: r.department?.name || '—',
        payrollsCount: 0,
        totalNetPaid: 0,
        totalGross: 0,
        latestPeriod: `${MONTH_NAMES[r.month - 1]} ${r.year}`,
        latestStatus: r.status,
      });
    }
    const eEntry = byEmployee.get(empKey);
    eEntry.payrollsCount += 1;
    eEntry.totalGross += r.grossSalary || 0;
    if (r.status === 'Paid') eEntry.totalNetPaid += r.netPayableSalary || 0;
  }

  return sendSuccess(res, 200, 'Payroll reports retrieved.', {
    totals: {
      recordsCount: records.length,
      totalGross: Math.round(totalGross * 100) / 100,
      totalDeductions: Math.round(totalDeductions * 100) / 100,
      totalNetPayable: Math.round(totalNetPayable * 100) / 100,
    },
    departmentExpense: Array.from(byDept.values()).sort((a, b) => b.totalNetPayable - a.totalNetPayable),
    monthlySummary: Array.from(byMonth.values()),
    employeeHistory: Array.from(byEmployee.values()),
  });
});

// @desc    Export filtered payroll report to Excel-compatible UTF-8 BOM CSV (Admin/HR only)
// @route   GET /api/payroll/reports/export
// @access  Private/Admin
const exportPayrollCsv = asyncHandler(async (req, res, next) => {
  const { month = '', year = '', department = '', status = '' } = req.query;
  const query = {};
  if (month) query.month = Number(month);
  if (year) query.year = Number(year);
  if (status && ['Pending', 'Processed', 'Paid'].includes(status.trim())) query.status = status.trim();
  if (department && /^[a-fA-F0-9]{24}$/.test(department.trim())) query.department = department.trim();

  const headers = [
    'Period',
    'Employee ID',
    'Employee Name',
    'Department',
    'Designation',
    'Basic Salary',
    'HRA',
    'Other Allowances',
    'Bonus',
    'Gross Salary',
    'Deductions',
    'Net Payable Salary',
    'Status',
    'Payment Date (IST)',
    'Payment Reference',
  ];

  const filename = `worksphere-payroll-${year || 'all'}-${month || 'all'}.csv`;
  const cursor = Payroll.find(query)
    .populate('employee', 'employeeId fullName email designation')
    .populate('department', 'name code')
    .sort({ year: -1, month: -1 })
    .lean()
    .cursor();

  let clientClosed = false;
  const onClose = () => {
    clientClosed = true;
    if (typeof cursor.close === 'function') {
      cursor.close().catch(() => {});
    }
  };
  req.on('close', onClose);

  try {
    res.status(200);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.write(`\uFEFF${headers.map(csvCell).join(',')}`);

    for await (const r of cursor) {
      if (clientClosed || res.destroyed || res.writableEnded) break;
      const rowLine = [
        `${MONTH_NAMES[r.month - 1]} ${r.year}`,
        r.employee?.employeeId || '—',
        r.employee?.fullName || '—',
        r.department?.name || '—',
        r.employee?.designation || '—',
        r.basicSalary,
        r.hra,
        r.otherAllowances,
        r.bonus,
        r.grossSalary,
        r.deductions,
        r.netPayableSalary,
        r.status,
        r.paymentDate ? formatDDMMYYYY(r.paymentDate.toISOString().slice(0, 10)) : '—',
        r.paymentReference || '—',
      ]
        .map(csvCell)
        .join(',');

      const canContinue = res.write(`\r\n${rowLine}`);
      if (!canContinue && !clientClosed && !res.destroyed) {
        await new Promise((resolve) => res.once('drain', resolve));
      }
    }

    if (!clientClosed && !res.destroyed && !res.writableEnded) {
      res.end();
    }
  } catch (err) {
    if (!res.headersSent) {
      return next(err);
    }
    if (!res.destroyed && !res.writableEnded) {
      res.destroy(err);
    }
  } finally {
    req.off('close', onClose);
    if (typeof cursor.close === 'function') {
      await cursor.close().catch(() => {});
    }
  }
});

// @desc    Employee self-service: view OWN salary structure & monthly payroll history ONLY
// @route   GET /api/payroll/my
// @access  Private
const getMySalaryAndPayrolls = asyncHandler(async (req, res) => {
  if (!req.employee) {
    return sendSuccess(res, 200, 'No employee profile linked to this account.', {
      employee: null,
      salary: null,
      payrolls: [],
    });
  }

  const [employee, salary, payrolls] = await Promise.all([
    Employee.findById(req.employee._id)
      .populate('department', 'name code')
      .select('employeeId fullName email designation department joiningDate'),
    SalaryStructure.findOne({ employee: req.employee._id })
      .select('-revisions.updatedBy')
      .lean(),
    Payroll.find({ employee: req.employee._id })
      .populate('department', 'name code')
      .sort({ year: -1, month: -1 })
      .lean(),
  ]);

  return sendSuccess(res, 200, 'Your salary and payroll history retrieved.', {
    employee,
    salary: salary || null,
    payrolls,
  });
});

// @desc    Download PDF payslip (strictly Admin OR the owning Employee ONLY)
// @route   GET /api/payroll/records/:id/payslip
// @access  Private
const downloadPayslipPdf = asyncHandler(async (req, res) => {
  const payroll = await Payroll.findById(req.params.id)
    .populate({
      path: 'employee',
      select: 'employeeId fullName email designation department user',
      populate: { path: 'department', select: 'name code' },
    })
    .populate('department', 'name code');

  if (!payroll) {
    throw new ApiError(404, 'Payroll record not found.');
  }

  const isOwner =
    payroll.employee?.user && payroll.employee.user.toString() === req.user._id.toString();
  if (req.user.role !== 'admin' && !isOwner) {
    throw new ApiError(403, 'You do not have permission to download another employee’s payslip.');
  }

  const pdfBuffer = await generatePayslipPdfBuffer(payroll);
  const empId = payroll.employee?.employeeId || 'EMP';
  const period = `${payroll.year}-${String(payroll.month).padStart(2, '0')}`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="WorkSphere-Payslip-${empId}-${period}.pdf"`
  );
  return res.status(200).send(pdfBuffer);
});

module.exports = {
  listEmployeeSalaries,
  getEmployeeSalary,
  upsertEmployeeSalary,
  generatePayroll,
  listPayrollRecords,
  updatePayrollStatus,
  getPayrollReports,
  exportPayrollCsv,
  getMySalaryAndPayrolls,
  downloadPayslipPdf,
};
