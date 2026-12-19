const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const formatINR = (amount = 0) =>
  `INR ${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDDMMYYYY = (dateVal) => {
  if (!dateVal) return '-';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
    .format(d)
    .replace(/\//g, '-');
};

/**
 * Escapes ASCII text for PDF literal strings inside (...) operators.
 */
const pdfEsc = (value = '') =>
  String(value)
    .replace(/[^\x20-\x7E]/g, '-')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

/**
 * Generates a valid, zero-dependency PDF 1.4 payslip Buffer for a populated Payroll document.
 */
const generatePayslipPdfBuffer = async (payroll) => {
  const emp = payroll.employee || {};
  const dept = payroll.department || emp.department || {};
  const monthLabel = `${MONTH_NAMES[(payroll.month || 1) - 1] || payroll.month} ${payroll.year}`;

  const lines = [];
  const addText = (x, y, size, font, text, rgb = '0.06 0.09 0.16') => {
    lines.push('BT');
    lines.push(`/${font} ${size} Tf`);
    lines.push(`${rgb} rg`);
    lines.push(`1 0 0 1 ${x} ${y} Tm`);
    lines.push(`(${pdfEsc(text)}) Tj`);
    lines.push('ET');
  };

  // Header bar (Indigo #4F46E5)
  lines.push('0.31 0.27 0.90 rg');
  lines.push('48 730 499 64 re f');
  addText(64, 766, 18, 'F2', 'WorkSphere', '1 1 1');
  addText(64, 746, 10, 'F1', 'Employee Management System - Official Salary Payslip', '0.92 0.94 1');
  addText(410, 766, 12, 'F2', monthLabel, '1 1 1');
  addText(410, 746, 9, 'F1', `Status: ${payroll.status}`, '0.92 0.94 1');

  // Employee details box
  lines.push('0.80 0.84 0.88 RG 1 w');
  lines.push('48 634 499 82 re S');
  addText(64, 696, 8, 'F2', 'EMPLOYEE NAME', '0.39 0.45 0.55');
  addText(64, 681, 11, 'F2', emp.fullName || '-');
  addText(260, 696, 8, 'F2', 'EMPLOYEE ID', '0.39 0.45 0.55');
  addText(260, 681, 11, 'F1', emp.employeeId || '-');
  addText(410, 696, 8, 'F2', 'PAY PERIOD', '0.39 0.45 0.55');
  addText(410, 681, 11, 'F1', monthLabel);

  addText(64, 660, 8, 'F2', 'DEPARTMENT', '0.39 0.45 0.55');
  addText(64, 646, 10, 'F1', dept.name || '-');
  addText(260, 660, 8, 'F2', 'DESIGNATION', '0.39 0.45 0.55');
  addText(260, 646, 10, 'F1', emp.designation || '-');
  addText(410, 660, 8, 'F2', 'PAYMENT DATE', '0.39 0.45 0.55');
  addText(410, 646, 10, 'F1', formatDDMMYYYY(payroll.paymentDate));

  // Table header
  lines.push('0.95 0.96 0.98 rg');
  lines.push('48 586 499 26 re f');
  addText(64, 595, 10, 'F2', 'Salary Component', '0.20 0.25 0.33');
  addText(420, 595, 10, 'F2', 'Amount', '0.20 0.25 0.33');

  const rows = [
    ['Basic Salary', formatINR(payroll.basicSalary), false],
    ['House Rent Allowance (HRA)', formatINR(payroll.hra), false],
    ['Other Allowances', formatINR(payroll.otherAllowances), false],
    ['Bonus / Incentives', formatINR(payroll.bonus), false],
    ['Gross Salary', formatINR(payroll.grossSalary), true],
    ['Total Deductions', `- ${formatINR(payroll.deductions)}`, false],
  ];

  let y = 560;
  for (const [label, amount, bold] of rows) {
    lines.push('0.89 0.91 0.94 RG 0.7 w');
    lines.push(`48 ${y} 499 26 re S`);
    addText(64, y + 9, 10, bold ? 'F2' : 'F1', label);
    addText(405, y + 9, 10, bold ? 'F2' : 'F1', amount);
    y -= 26;
  }

  // Net Payable box
  y -= 14;
  lines.push('0.93 0.95 1 rg');
  lines.push(`48 ${y} 499 38 re f`);
  addText(64, y + 14, 12, 'F2', 'Net Payable Salary', '0.19 0.18 0.51');
  addText(405, y + 13, 13, 'F2', formatINR(payroll.netPayableSalary), '0.19 0.18 0.51');

  // Payment details & footer
  addText(
    48,
    y - 26,
    9,
    'F1',
    `Payment Reference: ${payroll.paymentReference || 'Pending / Not recorded'}`,
    '0.28 0.33 0.41'
  );
  if (payroll.remarks) {
    addText(48, y - 42, 9, 'F1', `Remarks: ${payroll.remarks}`, '0.28 0.33 0.41');
  }
  addText(
    110,
    48,
    9,
    'F1',
    `Generated on ${formatDDMMYYYY(new Date())} (IST) - WorkSphere HR System`,
    '0.39 0.45 0.55'
  );

  const streamContent = lines.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
};

module.exports = { generatePayslipPdfBuffer, MONTH_NAMES };
