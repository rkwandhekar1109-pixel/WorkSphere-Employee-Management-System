/**
 * Safe database seeding utility for WorkSphere.
 *
 * Usage:
 *   npm run seed              -> Creates the Admin user from environment variables.
 *   node utils/seed.js --demo -> Also inserts realistic sample departments, employees,
 *                                attendance records, and leave requests (development only).
 *
 * Security note:
 *   Credentials are ALWAYS read from environment variables (.env) — never hardcoded.
 */
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Department = require('../models/Department');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const { normalizeToUTCDate, countInclusiveDays } = require('./dateUtils');
const { normalizeIndianMobile } = require('./phoneUtils');

dotenv.config();

const isDemoMode = process.argv.includes('--demo');

const runSeed = async () => {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || '';
  const adminName = (process.env.SEED_ADMIN_NAME || 'System Administrator').trim();
  const adminMobile = normalizeIndianMobile(process.env.SEED_ADMIN_MOBILE || '');

  if (!adminEmail || !adminPassword) {
    console.error(
      'Error: SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in server/.env before running the seed script.'
    );
    process.exit(1);
  }

  if (adminPassword.length < 8) {
    console.error('Error: SEED_ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  if (isDemoMode && process.env.NODE_ENV === 'production') {
    console.error('Error: --demo sample data seeding is disabled in production.');
    process.exit(1);
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD || '';
  if (isDemoMode && (!demoPassword || demoPassword.length < 8)) {
    console.error(
      'Error: SEED_DEMO_PASSWORD (min 8 chars) must be set in server/.env when using --demo.'
    );
    process.exit(1);
  }

  await connectDB();

  // 1. Ensure Admin User exists (idempotent)
  let adminUser = await User.findOne({ email: adminEmail });
  if (!adminUser) {
    adminUser = await User.create({
      name: adminName,
      email: adminEmail,
      ...(adminMobile ? { mobile: adminMobile } : {}),
      password: adminPassword,
      role: 'admin',
      isActive: true,
    });
    console.log(`Created admin account: ${adminUser.email}`);
  } else {
    if (adminMobile && !adminUser.mobile) {
      adminUser.mobile = adminMobile;
      await adminUser.save({ validateBeforeSave: false });
      console.log(`Updated admin mobile for: ${adminUser.email}`);
    } else {
      console.log(`Admin account already exists: ${adminUser.email}`);
    }
  }

  if (!isDemoMode) {
    console.log('Seed completed (admin only). Pass --demo to populate sample HR data.');
    await mongoose.connection.close();
    return;
  }

  // 2. Seed Departments (idempotent by name)
  const deptSpecs = [
    { name: 'Engineering', code: 'ENG', description: 'Product development, cloud infrastructure, and QA.' },
    { name: 'Human Resources', code: 'HR', description: 'Talent acquisition, onboarding, and employee relations.' },
    { name: 'Design', code: 'DSN', description: 'UI/UX design systems and user research.' },
    { name: 'Sales & Marketing', code: 'SM', description: 'Growth, partnerships, and customer acquisition.' },
    { name: 'Finance', code: 'FIN', description: 'Payroll, budgeting, and financial compliance.' },
  ];

  const deptMap = {};
  for (const spec of deptSpecs) {
    let dept = await Department.findOne({ name: spec.name });
    if (!dept) {
      dept = await Department.create(spec);
      console.log(`Created department: ${dept.name}`);
    }
    deptMap[spec.code] = dept;
  }

  // 3. Seed Sample Employees (idempotent by employeeId / email)
  const employeeSpecs = [
    {
      employeeId: 'WS-1001',
      fullName: 'Aarav Mehta',
      email: 'aarav.mehta@worksphere.local',
      phone: '+91 98765 43210',
      department: deptMap.ENG._id,
      designation: 'Senior Software Engineer',
      joiningDate: '2024-03-15',
      employmentStatus: 'Active',
      address: 'Bengaluru, Karnataka',
      emergencyContact: 'Neha Mehta (+91 98765 11111)',
      bio: 'Full-stack engineer focused on scalable Node.js APIs and React dashboards.',
    },
    {
      employeeId: 'WS-1002',
      fullName: 'Priya Nair',
      email: 'priya.nair@worksphere.local',
      phone: '+91 98765 43211',
      department: deptMap.DSN._id,
      designation: 'Product Designer',
      joiningDate: '2024-06-01',
      employmentStatus: 'Active',
      address: 'Kochi, Kerala',
      emergencyContact: 'Rohan Nair (+91 98765 22222)',
      bio: 'Designs accessible, clean enterprise interfaces and component systems.',
    },
    {
      employeeId: 'WS-1003',
      fullName: 'Vikram Joshi',
      email: 'vikram.joshi@worksphere.local',
      phone: '+91 98765 43212',
      department: deptMap.ENG._id,
      designation: 'Backend Developer',
      joiningDate: '2025-01-10',
      employmentStatus: 'Active',
      address: 'Pune, Maharashtra',
      emergencyContact: 'Suresh Joshi (+91 98765 33333)',
      bio: 'Specializes in MongoDB schema design and cloud deployments.',
    },
    {
      employeeId: 'WS-1004',
      fullName: 'Ananya Verma',
      email: 'ananya.verma@worksphere.local',
      phone: '+91 98765 43213',
      department: deptMap.HR._id,
      designation: 'HR Coordinator',
      joiningDate: '2024-08-20',
      employmentStatus: 'Active',
      address: 'Gurugram, Haryana',
      emergencyContact: 'Kavita Verma (+91 98765 44444)',
      bio: 'Coordinates onboarding, leave tracking, and workplace culture programs.',
    },
    {
      employeeId: 'WS-1005',
      fullName: 'Rohan Kulkarni',
      email: 'rohan.kulkarni@worksphere.local',
      phone: '+91 98765 43214',
      department: deptMap.SM._id,
      designation: 'Account Executive',
      joiningDate: '2025-02-03',
      employmentStatus: 'On Leave',
      address: 'Mumbai, Maharashtra',
      emergencyContact: 'Meera Kulkarni (+91 98765 55555)',
      bio: 'Handles enterprise client relationships and solution demos.',
    },
    {
      employeeId: 'WS-1006',
      fullName: 'Sneha Reddy',
      email: 'sneha.reddy@worksphere.local',
      phone: '+91 98765 43215',
      department: deptMap.FIN._id,
      designation: 'Financial Analyst',
      joiningDate: '2024-11-12',
      employmentStatus: 'Active',
      address: 'Hyderabad, Telangana',
      emergencyContact: 'Kiran Reddy (+91 98765 66666)',
      bio: 'Oversees departmental budgets, payroll reconciliation, and reporting.',
    },
    {
      employeeId: 'WS-1007',
      fullName: 'Karthik Iyer',
      email: 'karthik.iyer@worksphere.local',
      phone: '+91 98765 43216',
      department: deptMap.ENG._id,
      designation: 'QA Engineer',
      joiningDate: '2025-04-07',
      employmentStatus: 'Active',
      address: 'Chennai, Tamil Nadu',
      emergencyContact: 'Lakshmi Iyer (+91 98765 77777)',
      bio: 'Maintains API integration tests and release quality checklists.',
    },
    {
      employeeId: 'WS-1008',
      fullName: 'Divya Sharma',
      email: 'divya.sharma@worksphere.local',
      phone: '+91 98765 43217',
      department: deptMap.SM._id,
      designation: 'Content Strategist',
      joiningDate: '2023-10-02',
      employmentStatus: 'Inactive',
      address: 'Jaipur, Rajasthan',
      emergencyContact: 'Amit Sharma (+91 98765 88888)',
      bio: 'Former product marketing writer.',
    },
  ];

  const createdEmployees = [];
  for (const spec of employeeSpecs) {
    const normalizedMobile = normalizeIndianMobile(spec.phone);
    let emp = await Employee.findOne({ employeeId: spec.employeeId });
    if (!emp) {
      let user = await User.findOne({ email: spec.email });
      if (!user) {
        user = await User.create({
          name: spec.fullName,
          email: spec.email,
          ...(normalizedMobile ? { mobile: normalizedMobile } : {}),
          password: demoPassword,
          role: 'employee',
          isActive: spec.employmentStatus !== 'Inactive',
        });
      }
      emp = await Employee.create({
        ...spec,
        user: user._id,
        joiningDate: normalizeToUTCDate(spec.joiningDate),
      });
      console.log(`Created employee: ${emp.employeeId} (${emp.fullName})`);
    } else if (normalizedMobile) {
      await User.findOneAndUpdate(
        { _id: emp.user, $or: [{ mobile: { $exists: false } }, { mobile: null }, { mobile: '' }] },
        { $set: { mobile: normalizedMobile } }
      );
    }
    createdEmployees.push(emp);
  }

  // 4. Seed Attendance over last 7 days (skip duplicates safely)
  const today = normalizeToUTCDate(new Date());
  const statusesPattern = ['Present', 'Present', 'Present', 'Present', 'Half Day', 'Present', 'Absent'];

  let attCount = 0;
  for (let dayOffset = 6; dayOffset >= 0; dayOffset -= 1) {
    const day = new Date(today.getTime() - dayOffset * 24 * 60 * 60 * 1000);
    for (let i = 0; i < createdEmployees.length; i += 1) {
      const emp = createdEmployees[i];
      if (emp.employmentStatus === 'Inactive') continue;
      const status =
        emp.employmentStatus === 'On Leave' && dayOffset <= 1
          ? 'Absent'
          : statusesPattern[(i + dayOffset) % statusesPattern.length];

      const exists = await Attendance.findOne({ employee: emp._id, date: day });
      if (!exists) {
        await Attendance.create({
          employee: emp._id,
          date: day,
          status,
          checkInTime: status === 'Absent' ? '' : '09:30',
          checkOutTime: status === 'Absent' ? '' : status === 'Half Day' ? '13:30' : '18:00',
          notes: status === 'Half Day' ? 'Left early for personal appointment.' : '',
          markedBy: adminUser._id,
        });
        attCount += 1;
      }
    }
  }
  console.log(`Seeded ${attCount} attendance records.`);

  // 5. Seed sample Leave Requests if none exist yet
  const existingLeaves = await LeaveRequest.countDocuments();
  if (existingLeaves === 0 && createdEmployees.length >= 5) {
    const addDays = (base, days) => new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
    const leaves = [
      {
        employee: createdEmployees[0]._id,
        leaveType: 'Casual',
        startDate: addDays(today, 3),
        endDate: addDays(today, 4),
        reason: 'Attending a family function out of town.',
        status: 'Pending',
      },
      {
        employee: createdEmployees[1]._id,
        leaveType: 'Sick',
        startDate: addDays(today, 1),
        endDate: addDays(today, 2),
        reason: 'Scheduled dental procedure and recovery.',
        status: 'Pending',
      },
      {
        employee: createdEmployees[2]._id,
        leaveType: 'Annual',
        startDate: addDays(today, -10),
        endDate: addDays(today, -7),
        reason: 'Planned annual vacation with family.',
        status: 'Approved',
        reviewedBy: adminUser._id,
        reviewedAt: addDays(today, -12),
        reviewComment: 'Approved. Please hand over ongoing tickets before leaving.',
      },
      {
        employee: createdEmployees[4]._id,
        leaveType: 'Emergency',
        startDate: addDays(today, -1),
        endDate: addDays(today, 1),
        reason: 'Urgent medical check-up for a family member.',
        status: 'Approved',
        reviewedBy: adminUser._id,
        reviewedAt: addDays(today, -2),
        reviewComment: 'Approved. Take care!',
      },
      {
        employee: createdEmployees[3]._id,
        leaveType: 'Unpaid',
        startDate: addDays(today, -20),
        endDate: addDays(today, -18),
        reason: 'Extended personal travel request during onboarding week.',
        status: 'Rejected',
        reviewedBy: adminUser._id,
        reviewedAt: addDays(today, -22),
        reviewComment: 'Conflicts with scheduled campus hiring interviews.',
      },
    ];

    for (const item of leaves) {
      await LeaveRequest.create({
        ...item,
        totalDays: countInclusiveDays(item.startDate, item.endDate),
      });
    }
    console.log(`Seeded ${leaves.length} sample leave requests.`);
  }

  console.log('Demo seed completed successfully.');
  await mongoose.connection.close();
};

runSeed().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await mongoose.connection.close();
  process.exit(1);
});
