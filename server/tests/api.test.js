process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-for-worksphere-suite';
process.env.JWT_EXPIRES_IN = '1h';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Department = require('../models/Department');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const EmployeeInvite = require('../models/EmployeeInvite');

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/worksphere_test';

let adminToken;
let employeeToken;
let engDeptId;
let hrDeptId;
let createdEmployeeId;
let createdEmployee2Id;
let createdLeaveId;

beforeAll(async () => {
  await mongoose.connect(TEST_MONGO_URI);
  await Promise.all([
    User.deleteMany({}),
    Department.deleteMany({}),
    Employee.deleteMany({}),
    Attendance.deleteMany({}),
    LeaveRequest.deleteMany({}),
    EmployeeInvite.deleteMany({}),
  ]);

  await User.create({
    name: 'Test Admin',
    email: 'admin@test.local',
    mobile: '9876500099',
    password: 'AdminPassword123',
    role: 'admin',
    isActive: true,
  });
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

describe('Health Check', () => {
  test('GET /api/health returns 200', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});

describe('Authentication & Authorization', () => {
  test('POST /api/auth/login succeeds for valid admin credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.local', password: 'AdminPassword123' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.user.role).toBe('admin');
    adminToken = res.body.data.token;
  });

  test('POST /api/auth/login fails for wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.local', password: 'WrongPassword!' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/auth/login validates missing fields', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('Protected routes reject unauthenticated access with 401', async () => {
    const res = await request(app).get('/api/employees');
    expect(res.status).toBe(401);
  });

  test('GET /api/auth/me returns authenticated user without password', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('admin@test.local');
    expect(res.body.data.user.password).toBeUndefined();
  });
});

describe('Department Management', () => {
  test('Admin can create departments', async () => {
    const res1 = await request(app)
      .post('/api/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Engineering', code: 'ENG', description: 'Product dev team' });
    expect(res1.status).toBe(201);
    engDeptId = res1.body.data._id;

    const res2 = await request(app)
      .post('/api/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Human Resources', code: 'HR', description: 'People ops' });
    expect(res2.status).toBe(201);
    hrDeptId = res2.body.data._id;
  });

  test('Duplicate department name returns 409', async () => {
    const res = await request(app)
      .post('/api/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'engineering', code: 'EN2' });
    expect(res.status).toBe(409);
  });

  test('Admin can update a department', async () => {
    const res = await request(app)
      .put(`/api/departments/${hrDeptId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ description: 'Talent acquisition and employee relations' });
    expect(res.status).toBe(200);
    expect(res.body.data.description).toBe('Talent acquisition and employee relations');
  });
});

describe('Employee Management & RBAC', () => {
  test('Admin can create an employee', async () => {
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'EMP-001',
        fullName: 'Alice Tester',
        email: 'alice@test.local',
        password: 'EmployeePassword123',
        phone: '+91 90000 00001',
        department: engDeptId,
        designation: 'Software Engineer',
        joiningDate: '2025-01-15',
        employmentStatus: 'Active',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.employeeId).toBe('EMP-001');
    createdEmployeeId = res.body.data._id;
  });

  test('Admin can create a second employee', async () => {
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'EMP-002',
        fullName: 'Bob Tester',
        email: 'bob@test.local',
        password: 'EmployeePassword123',
        department: engDeptId,
        designation: 'QA Engineer',
        joiningDate: '2025-02-01',
      });

    expect(res.status).toBe(201);
    createdEmployee2Id = res.body.data._id;
  });

  test('Duplicate employee ID returns 409', async () => {
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'EMP-001',
        fullName: 'Duplicate ID User',
        email: 'dup-id@test.local',
        password: 'Password123',
        department: engDeptId,
        designation: 'Engineer',
        joiningDate: '2025-03-01',
      });
    expect(res.status).toBe(409);
  });

  test('Duplicate employee email returns 409', async () => {
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'EMP-099',
        fullName: 'Duplicate Email User',
        email: 'alice@test.local',
        password: 'Password123',
        department: engDeptId,
        designation: 'Engineer',
        joiningDate: '2025-03-01',
      });
    expect(res.status).toBe(409);
  });

  test('Invalid employee ObjectId returns 400', async () => {
    const res = await request(app)
      .get('/api/employees/not-a-valid-id')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
  });

  test('Admin can list, search, and update employees', async () => {
    const listRes = await request(app)
      .get('/api/employees?search=Alice&page=1&limit=5')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(1);
    expect(listRes.body.pagination.total).toBe(1);

    const updateRes = await request(app)
      .put(`/api/employees/${createdEmployeeId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ designation: 'Senior Software Engineer' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.designation).toBe('Senior Software Engineer');
  });

  test('Cannot delete department while employees are assigned without reassignment', async () => {
    const res = await request(app)
      .delete(`/api/departments/${engDeptId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(409);
  });

  test('Employee can log in and cannot access admin routes or other employees', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@test.local', password: 'EmployeePassword123' });
    expect(loginRes.status).toBe(200);
    employeeToken = loginRes.body.data.token;

    // Admin list denied
    const listRes = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(listRes.status).toBe(403);

    // Other employee record denied
    const otherRes = await request(app)
      .get(`/api/employees/${createdEmployee2Id}`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(otherRes.status).toBe(403);

    // Own record allowed
    const ownRes = await request(app)
      .get(`/api/employees/${createdEmployeeId}`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(ownRes.status).toBe(200);
  });

  test('Employee profile update cannot elevate role or alter privileged fields', async () => {
    const res = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        phone: '+91 91111 22222',
        role: 'admin',
        employeeId: 'HACKED-999',
        designation: 'CEO',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('employee');
    expect(res.body.data.employee.phone).toBe('+91 91111 22222');
    expect(res.body.data.employee.employeeId).toBe('EMP-001');
    expect(res.body.data.employee.designation).toBe('Senior Software Engineer');
  });
});

describe('Attendance Management', () => {
  test('Admin can mark attendance and duplicate for same date returns 409', async () => {
    const first = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employee: createdEmployeeId,
        date: '2026-12-18',
        status: 'Present',
        checkInTime: '09:30',
        checkOutTime: '18:00',
      });
    expect(first.status).toBe(201);

    const dup = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employee: createdEmployeeId,
        date: '2026-12-18',
        status: 'Absent',
      });
    expect(dup.status).toBe(409);
  });

  test('Employee cannot mark attendance', async () => {
    const res = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ employee: createdEmployeeId, date: '2026-12-19', status: 'Present' });
    expect(res.status).toBe(403);
  });

  test('Employee can view own attendance history', async () => {
    const res = await request(app)
      .get('/api/attendance/my')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.records.length).toBe(1);
    expect(res.body.data.summary.present).toBe(1);
  });
});

describe('Leave Request Workflow', () => {
  test('Rejects invalid date range (endDate before startDate)', async () => {
    const res = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        leaveType: 'Casual',
        startDate: '2026-12-25',
        endDate: '2026-12-20',
        reason: 'Invalid range test reason',
      });
    expect(res.status).toBe(400);
  });

  test('Employee can submit a leave request and Admin can approve it', async () => {
    const submitRes = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        leaveType: 'Sick',
        startDate: '2026-12-22',
        endDate: '2026-12-23',
        reason: 'Recovering from seasonal flu.',
      });
    expect(submitRes.status).toBe(201);
    expect(submitRes.body.data.totalDays).toBe(2);
    expect(submitRes.body.data.status).toBe('Pending');
    createdLeaveId = submitRes.body.data._id;

    // Employee cannot approve own leave
    const selfReview = await request(app)
      .patch(`/api/leaves/${createdLeaveId}/review`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ status: 'Approved' });
    expect(selfReview.status).toBe(403);

    // Admin approves
    const approveRes = await request(app)
      .patch(`/api/leaves/${createdLeaveId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Approved', reviewComment: 'Approved, get well soon!' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('Approved');
    expect(approveRes.body.data.reviewedBy).toBeTruthy();

    // Cannot re-review already approved request
    const reReview = await request(app)
      .patch(`/api/leaves/${createdLeaveId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Rejected' });
    expect(reReview.status).toBe(400);
  });
});

describe('Dashboard & Safe Deletion', () => {
  test('Admin dashboard returns live aggregated stats', async () => {
    const res = await request(app)
      .get('/api/dashboard/admin')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.stats.totalEmployees).toBe(2);
    expect(res.body.data.stats.departmentCount).toBe(2);
  });

  test('Employee cannot access admin dashboard', async () => {
    const res = await request(app)
      .get('/api/dashboard/admin')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(res.status).toBe(403);
  });

  test('Department deletion succeeds when reassignTo is supplied', async () => {
    const res = await request(app)
      .delete(`/api/departments/${engDeptId}?reassignTo=${hrDeptId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.reassignedCount).toBe(2);
  });

  test('Admin can delete an employee', async () => {
    const res = await request(app)
      .delete(`/api/employees/${createdEmployee2Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
  });

  test('Invalid dateOfBirth returns 400 on employee update', async () => {
    const res = await request(app)
      .put(`/api/employees/${createdEmployeeId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dateOfBirth: '2026-02-30' });
    expect(res.status).toBe(400);
  });

  test('Attendance with status Absent clears check-in and check-out times', async () => {
    const createRes = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employee: createdEmployeeId,
        date: '2026-12-21',
        status: 'Absent',
        checkInTime: '09:30',
        checkOutTime: '18:00',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.checkInTime).toBe('');
    expect(createRes.body.data.checkOutTime).toBe('');

    const presentRes = await request(app)
      .put(`/api/attendance/${createRes.body.data._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Present', checkInTime: '09:15', checkOutTime: '17:45' });
    expect(presentRes.status).toBe(200);
    expect(presentRes.body.data.checkInTime).toBe('09:15');

    const backToAbsent = await request(app)
      .put(`/api/attendance/${createRes.body.data._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Absent' });
    expect(backToAbsent.status).toBe(200);
    expect(backToAbsent.body.data.checkInTime).toBe('');
    expect(backToAbsent.body.data.checkOutTime).toBe('');
  });

  test('Overlapping leave request returns 409; approved leave cannot be cancelled by employee', async () => {
    const overlap = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        leaveType: 'Casual',
        startDate: '2026-12-23',
        endDate: '2026-12-24',
        reason: 'Overlapping leave request test.',
      });
    expect(overlap.status).toBe(409);

    const deleteApproved = await request(app)
      .delete(`/api/leaves/${createdLeaveId}`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(deleteApproved.status).toBe(400);
  });

  test('Admin can reject a pending leave and employee can cancel a pending leave', async () => {
    const pending1 = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        leaveType: 'Unpaid',
        startDate: '2027-01-05',
        endDate: '2027-01-06',
        reason: 'Personal trip request for rejection test.',
      });
    expect(pending1.status).toBe(201);

    const rejectRes = await request(app)
      .patch(`/api/leaves/${pending1.body.data._id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Rejected', reviewComment: 'Conflicts with release window.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('Rejected');

    const pending2 = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        leaveType: 'Casual',
        startDate: '2027-01-12',
        endDate: '2027-01-12',
        reason: 'Cancel test leave request.',
      });
    expect(pending2.status).toBe(201);

    const cancelRes = await request(app)
      .delete(`/api/leaves/${pending2.body.data._id}`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(cancelRes.status).toBe(200);
  });

  test('Employee dashboard returns own summary', async () => {
    const res = await request(app)
      .get('/api/dashboard/employee')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.employee.employeeId).toBe('EMP-001');
    expect(res.body.data.leaveSummary.approved).toBe(1);
    expect(res.body.data.leaveSummary.rejected).toBe(1);
  });

  test('Change password enforces current password and complexity', async () => {
    const wrong = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ currentPassword: 'WrongCurrentPassword', newPassword: 'NewPassword123' });
    expect(wrong.status).toBe(401);

    const weak = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ currentPassword: 'EmployeePassword123', newPassword: 'onlyletters' });
    expect(weak.status).toBe(400);

    const ok = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ currentPassword: 'EmployeePassword123', newPassword: 'NewPassword123' });
    expect(ok.status).toBe(200);

    const relogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@test.local', password: 'NewPassword123' });
    expect(relogin.status).toBe(200);
  });

  test('Inactive employee cannot log in', async () => {
    const deactivate = await request(app)
      .put(`/api/employees/${createdEmployeeId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ employmentStatus: 'Inactive' });
    expect(deactivate.status).toBe(200);

    const loginAttempt = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@test.local', password: 'NewPassword123' });
    expect(loginAttempt.status).toBe(403);
  });

  test('Disallowed CORS origin returns 403 JSON instead of 500', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  test('Unknown route returns 404 JSON', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('Whitelist Onboarding & Multi-Portal Auth', () => {
  let approvedInviteId;
  let revokedInviteId;
  let invitedEmpToken;

  test('HR can log in using email and Indian mobile number', async () => {
    const byEmail = await request(app)
      .post('/api/auth/hr/login')
      .send({ identifier: 'admin@test.local', password: 'AdminPassword123' });
    expect(byEmail.status).toBe(200);
    expect(byEmail.body.data.user.role).toBe('admin');

    const byMobile = await request(app)
      .post('/api/auth/hr/login')
      .send({ identifier: '+91 98765 00099', password: 'AdminPassword123' });
    expect(byMobile.status).toBe(200);
    expect(byMobile.body.data.user.email).toBe('admin@test.local');
  });

  test('HR account cannot sign in via Employee Portal endpoint', async () => {
    const res = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'admin@test.local', password: 'AdminPassword123' });
    expect(res.status).toBe(403);
  });

  test('Public access to whitelist endpoint is denied (401)', async () => {
    const res = await request(app).get('/api/invitations');
    expect(res.status).toBe(401);
  });

  test('Unwhitelisted employee cannot register (403)', async () => {
    const res = await request(app)
      .post('/api/auth/employee/register')
      .send({
        fullName: 'Unauthorized Person',
        mobile: '9876511122',
        email: 'stranger@test.local',
        password: 'StrongPassword@1',
        confirmPassword: 'StrongPassword@1',
      });
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  test('Registration validates Indian mobile, password strength, and confirmPassword', async () => {
    const badMobile = await request(app)
      .post('/api/auth/employee/register')
      .send({
        fullName: 'Bad Mobile',
        mobile: '12345',
        email: 'newbie@test.local',
        password: 'StrongPassword@1',
        confirmPassword: 'StrongPassword@1',
      });
    expect(badMobile.status).toBe(400);

    const weakPw = await request(app)
      .post('/api/auth/employee/register')
      .send({
        fullName: 'Weak PW',
        mobile: '9876511122',
        email: 'newbie@test.local',
        password: 'weakpassword',
        confirmPassword: 'weakpassword',
      });
    expect(weakPw.status).toBe(400);

    const mismatch = await request(app)
      .post('/api/auth/employee/register')
      .send({
        fullName: 'Mismatch PW',
        mobile: '9876511122',
        email: 'newbie@test.local',
        password: 'StrongPassword@1',
        confirmPassword: 'OtherPassword@2',
      });
    expect(mismatch.status).toBe(400);
  });

  test('HR can whitelist an email (normalized lowercase) and duplicate returns 409', async () => {
    const res = await request(app)
      .post('/api/invitations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: '  NewHire@Test.Local  ',
        invitedName: 'Riya Kapoor',
        department: hrDeptId,
        designation: 'HR Associate',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.email).toBe('newhire@test.local');
    expect(res.body.data.status).toBe('Approved');
    approvedInviteId = res.body.data._id;

    const dup = await request(app)
      .post('/api/invitations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'newhire@test.local' });
    expect(dup.status).toBe(409);
  });

  test('Whitelisted employee can register; backend forces employee role', async () => {
    const res = await request(app)
      .post('/api/auth/employee/register')
      .send({
        fullName: 'Riya Kapoor',
        mobile: '+91 98765 22233',
        email: 'NEWHIRE@TEST.LOCAL',
        password: 'StrongPassword@1',
        confirmPassword: 'StrongPassword@1',
        role: 'admin', // Must be ignored!
      });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('employee');
    expect(res.body.data.user.mobile).toBe('9876522233');
    expect(res.body.data.employeeId).toBeTruthy();
  });

  test('Same invitation cannot be reused (409) and duplicate mobile is rejected (409)', async () => {
    const reuse = await request(app)
      .post('/api/auth/employee/register')
      .send({
        fullName: 'Riya Reuse',
        mobile: '9876599988',
        email: 'newhire@test.local',
        password: 'StrongPassword@1',
        confirmPassword: 'StrongPassword@1',
      });
    expect(reuse.status).toBe(409);

    const invite2 = await request(app)
      .post('/api/invitations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'second@test.local' });
    expect(invite2.status).toBe(201);

    const dupMobile = await request(app)
      .post('/api/auth/employee/register')
      .send({
        fullName: 'Dup Mobile',
        mobile: '9876522233',
        email: 'second@test.local',
        password: 'StrongPassword@1',
        confirmPassword: 'StrongPassword@1',
      });
    expect(dupMobile.status).toBe(409);

    // Ensure failed registration rolled back invite to Approved
    const listRes = await request(app)
      .get('/api/invitations?search=second@test.local')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.body.data.items[0].status).toBe('Approved');
    revokedInviteId = invite2.body.data._id;
  });

  test('Used invitation cannot be revoked or deleted (400)', async () => {
    const rev = await request(app)
      .patch(`/api/invitations/${approvedInviteId}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rev.status).toBe(400);

    const del = await request(app)
      .delete(`/api/invitations/${approvedInviteId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(400);
  });

  test('Employee can log in via email and mobile, but wrong password fails', async () => {
    const wrong = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'newhire@test.local', password: 'WrongPassword@1' });
    expect(wrong.status).toBe(401);

    const byEmail = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'newhire@test.local', password: 'StrongPassword@1' });
    expect(byEmail.status).toBe(200);
    expect(byEmail.body.data.user.role).toBe('employee');

    const byMobile = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: '9876522233', password: 'StrongPassword@1' });
    expect(byMobile.status).toBe(200);
    invitedEmpToken = byMobile.body.data.token;
  });

  test('Employee cannot access HR portal login, HR dashboard, or whitelist APIs', async () => {
    const hrPortalAttempt = await request(app)
      .post('/api/auth/hr/login')
      .send({ identifier: 'newhire@test.local', password: 'StrongPassword@1' });
    expect(hrPortalAttempt.status).toBe(403);

    const listInvites = await request(app)
      .get('/api/invitations')
      .set('Authorization', `Bearer ${invitedEmpToken}`);
    expect(listInvites.status).toBe(403);

    const createInvite = await request(app)
      .post('/api/invitations')
      .set('Authorization', `Bearer ${invitedEmpToken}`)
      .send({ email: 'sneaky@test.local' });
    expect(createInvite.status).toBe(403);

    const hrDash = await request(app)
      .get('/api/dashboard/admin')
      .set('Authorization', `Bearer ${invitedEmpToken}`);
    expect(hrDash.status).toBe(403);
  });

  test('HR can revoke an unused invitation; revoked email cannot register', async () => {
    const rev = await request(app)
      .patch(`/api/invitations/${revokedInviteId}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rev.status).toBe(200);
    expect(rev.body.data.status).toBe('Revoked');

    const regAttempt = await request(app)
      .post('/api/auth/employee/register')
      .send({
        fullName: 'Revoked User',
        mobile: '9876588877',
        email: 'second@test.local',
        password: 'StrongPassword@1',
        confirmPassword: 'StrongPassword@1',
      });
    expect(regAttempt.status).toBe(403);

    // HR can re-approve the previously revoked email
    const reapprove = await request(app)
      .post('/api/invitations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'second@test.local', invitedName: 'Second User' });
    expect(reapprove.status).toBe(200);
    expect(reapprove.body.data.status).toBe('Approved');
  });
});

describe('Live Check-In / Break / Resume / Check-Out Workflow', () => {
  let empAToken;
  let empAId;
  let empBToken;
  let empBId;
  let empATodayRecordId;

  beforeAll(async () => {
    const createA = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'ATT-A',
        fullName: 'Attendance Emp A',
        email: 'atta@test.local',
        password: 'Password@123',
        phone: '+91 98765 50001',
        department: hrDeptId,
        designation: 'Engineer',
        joiningDate: '2026-01-01',
      });
    empAId = createA.body.data._id;

    const createB = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'ATT-B',
        fullName: 'Attendance Emp B',
        email: 'attb@test.local',
        password: 'Password@123',
        phone: '+91 98765 50002',
        department: hrDeptId,
        designation: 'Designer',
        joiningDate: '2026-01-01',
      });
    empBId = createB.body.data._id;

    const loginA = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'atta@test.local', password: 'Password@123' });
    empAToken = loginA.body.data.token;

    const loginB = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'attb@test.local', password: 'Password@123' });
    empBToken = loginB.body.data.token;
  });

  test('Unauthenticated requests are rejected with 401', async () => {
    expect((await request(app).get('/api/attendance/today')).status).toBe(401);
    expect((await request(app).post('/api/attendance/check-in')).status).toBe(401);
    expect((await request(app).post('/api/attendance/break')).status).toBe(401);
    expect((await request(app).post('/api/attendance/resume')).status).toBe(401);
    expect((await request(app).post('/api/attendance/check-out')).status).toBe(401);
  });

  test('Break, resume, and check-out before check-in are rejected with 400', async () => {
    expect(
      (await request(app).post('/api/attendance/break').set('Authorization', `Bearer ${empAToken}`)).status
    ).toBe(400);
    expect(
      (await request(app).post('/api/attendance/resume').set('Authorization', `Bearer ${empAToken}`)).status
    ).toBe(400);
    expect(
      (await request(app).post('/api/attendance/check-out').set('Authorization', `Bearer ${empAToken}`)).status
    ).toBe(400);
  });

  test('Check-in uses JWT identity (ignores spoofed employee ID), IST timezone, and blocks duplicates', async () => {
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set('Authorization', `Bearer ${empAToken}`)
      .send({ employee: empBId }); // Must be ignored!

    expect(res.status).toBe(201);
    expect(res.body.data.timezone).toBe('Asia/Kolkata');
    expect(res.body.data.record.employee.toString()).toBe(empAId);
    expect(res.body.data.record.sessionState).toBe('Working');
    expect(res.body.data.record.checkInAt).toBeTruthy();
    empATodayRecordId = res.body.data.record._id;

    // Duplicate check-in blocked
    const dup = await request(app)
      .post('/api/attendance/check-in')
      .set('Authorization', `Bearer ${empAToken}`);
    expect(dup.status).toBe(409);

    // Resume without active break blocked
    const invalidResume = await request(app)
      .post('/api/attendance/resume')
      .set('Authorization', `Bearer ${empAToken}`);
    expect(invalidResume.status).toBe(400);
  });

  test('Concurrent duplicate check-ins for Employee B allow only one success', async () => {
    const [r1, r2] = await Promise.all([
      request(app).post('/api/attendance/check-in').set('Authorization', `Bearer ${empBToken}`),
      request(app).post('/api/attendance/check-in').set('Authorization', `Bearer ${empBToken}`),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
  });

  test('Multiple break and resume cycles are stored separately and duplicate break is blocked', async () => {
    const b1 = await request(app)
      .post('/api/attendance/break')
      .set('Authorization', `Bearer ${empAToken}`);
    expect(b1.status).toBe(200);
    expect(b1.body.data.record.sessionState).toBe('On Break');
    expect(b1.body.data.record.breaks.length).toBe(1);

    // Duplicate break blocked
    const bDup = await request(app)
      .post('/api/attendance/break')
      .set('Authorization', `Bearer ${empAToken}`);
    expect(bDup.status).toBe(409);

    const res1 = await request(app)
      .post('/api/attendance/resume')
      .set('Authorization', `Bearer ${empAToken}`);
    expect(res1.status).toBe(200);
    expect(res1.body.data.record.sessionState).toBe('Working');
    expect(res1.body.data.record.breaks[0].endTime).toBeTruthy();

    // Second break cycle
    const b2 = await request(app)
      .post('/api/attendance/break')
      .set('Authorization', `Bearer ${empAToken}`);
    expect(b2.status).toBe(200);
    expect(b2.body.data.record.breaks.length).toBe(2);

    const res2 = await request(app)
      .post('/api/attendance/resume')
      .set('Authorization', `Bearer ${empAToken}`);
    expect(res2.status).toBe(200);
    expect(res2.body.data.record.breaks.length).toBe(2);
    expect(res2.body.data.record.breaks.every((b) => Boolean(b.endTime))).toBe(true);
  });

  test('Check-out calculates exact net working hours from MongoDB timestamps and locks the day', async () => {
    // Seed realistic timestamps directly in MongoDB to verify exact math:
    // 9 hours total (09:00 -> 18:00), two breaks of 30m + 15m = 45m -> net = 8h 15m = 29700s
    const nineHoursAgo = new Date(Date.now() - 9 * 3600 * 1000);
    const b1Start = new Date(nineHoursAgo.getTime() + 2 * 3600 * 1000);
    const b1End = new Date(b1Start.getTime() + 30 * 60 * 1000);
    const b2Start = new Date(nineHoursAgo.getTime() + 5 * 3600 * 1000);
    const b2End = new Date(b2Start.getTime() + 15 * 60 * 1000);

    await Attendance.findByIdAndUpdate(empATodayRecordId, {
      $set: {
        checkInAt: nineHoursAgo,
        sessionState: 'Working',
        breaks: [
          { startTime: b1Start, endTime: b1End, durationSeconds: 1800 },
          { startTime: b2Start, endTime: b2End, durationSeconds: 900 },
        ],
        totalBreakSeconds: 2700,
      },
    });

    const out = await request(app)
      .post('/api/attendance/check-out')
      .set('Authorization', `Bearer ${empAToken}`);
    expect(out.status).toBe(200);
    const rec = out.body.data.record;
    expect(rec.sessionState).toBe('Completed');
    expect(rec.checkOutAt).toBeTruthy();
    expect(rec.totalBreakSeconds).toBe(2700);
    expect(rec.netWorkingSeconds).toBe(rec.totalDurationSeconds - 2700);
    // Tolerance of 10s for execution time around 9 hours (32400 - 2700 = 29700)
    expect(rec.netWorkingSeconds).toBeGreaterThanOrEqual(29695);
    expect(rec.netWorkingSeconds).toBeLessThanOrEqual(29715);

    // Actions after checkout all blocked
    expect(
      (await request(app).post('/api/attendance/check-in').set('Authorization', `Bearer ${empAToken}`)).status
    ).toBe(409);
    expect(
      (await request(app).post('/api/attendance/break').set('Authorization', `Bearer ${empAToken}`)).status
    ).toBe(400);
    expect(
      (await request(app).post('/api/attendance/resume').set('Authorization', `Bearer ${empAToken}`)).status
    ).toBe(400);
    expect(
      (await request(app).post('/api/attendance/check-out').set('Authorization', `Bearer ${empAToken}`)).status
    ).toBe(409);
  });

  test('Check-out during an active break auto-closes the break safely', async () => {
    const startBreakRes = await request(app)
      .post('/api/attendance/break')
      .set('Authorization', `Bearer ${empBToken}`);
    expect(startBreakRes.status).toBe(200);
    expect(startBreakRes.body.data.record.sessionState).toBe('On Break');

    // Backdate check-in by 2h and break start by 20m to verify exact auto-close duration
    const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000);
    const twentyMinsAgo = new Date(Date.now() - 20 * 60 * 1000);
    await Attendance.findByIdAndUpdate(startBreakRes.body.data.record._id, {
      $set: {
        checkInAt: twoHoursAgo,
        breaks: [{ startTime: twentyMinsAgo, endTime: null, durationSeconds: 0 }],
      },
    });

    const out = await request(app)
      .post('/api/attendance/check-out')
      .set('Authorization', `Bearer ${empBToken}`);
    expect(out.status).toBe(200);
    expect(out.body.data.autoClosedBreak).toBe(true);
    const rec = out.body.data.record;
    expect(rec.sessionState).toBe('Completed');
    expect(rec.breaks[0].endTime).toBeTruthy();
    expect(rec.totalBreakSeconds).toBeGreaterThanOrEqual(1195);
    expect(rec.totalBreakSeconds).toBeLessThanOrEqual(1215);
    expect(rec.netWorkingSeconds).toBe(rec.totalDurationSeconds - rec.totalBreakSeconds);
  });

  test('Employee cannot access another employee attendance record; Admin can view full break history', async () => {
    const denied = await request(app)
      .get(`/api/attendance/${empATodayRecordId}`)
      .set('Authorization', `Bearer ${empBToken}`);
    expect(denied.status).toBe(403);

    const adminView = await request(app)
      .get(`/api/attendance/${empATodayRecordId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminView.status).toBe(200);
    expect(adminView.body.data.breaks.length).toBe(2);
    expect(adminView.body.data.sessionState).toBe('Completed');
  });

  test('Next working day allows a fresh Check In without colliding with yesterday', async () => {
    // Move Employee A's completed record to yesterday (UTC midnight - 1 day)
    const doc = await Attendance.findById(empATodayRecordId);
    const yesterday = new Date(doc.date.getTime() - 24 * 60 * 60 * 1000);
    await Attendance.findByIdAndUpdate(empATodayRecordId, { $set: { date: yesterday } });

    const todayBefore = await request(app)
      .get('/api/attendance/today')
      .set('Authorization', `Bearer ${empAToken}`);
    expect(todayBefore.status).toBe(200);
    expect(todayBefore.body.data.record).toBeNull();

    const nextDayCheckIn = await request(app)
      .post('/api/attendance/check-in')
      .set('Authorization', `Bearer ${empAToken}`);
    expect(nextDayCheckIn.status).toBe(201);
    expect(nextDayCheckIn.body.data.record.sessionState).toBe('Working');
  });
});

describe('Office Schedule, Maharashtra Holidays & Yearly Calendar (2027)', () => {
  const Holiday = require('../models/Holiday');
  const OfficeSchedule = require('../models/OfficeSchedule');
  const { getISTDateKey } = require('../utils/dateUtils');
  const { evaluateCheckIn, evaluateCheckOut } = require('../utils/scheduleUtils');

  let empToken;
  let empId;
  let otherEmpId;
  let draftHolidayId;

  beforeAll(async () => {
    await Promise.all([Holiday.deleteMany({}), OfficeSchedule.deleteMany({})]);

    const empRes = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'CAL-01',
        fullName: 'Calendar Employee',
        email: 'calemp@test.local',
        password: 'Password@123',
        phone: '+91 98765 60001',
        department: hrDeptId,
        designation: 'Analyst',
        joiningDate: '2026-01-01',
      });
    empId = empRes.body.data._id;

    const otherRes = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'CAL-02',
        fullName: 'Other Calendar Emp',
        email: 'calother@test.local',
        password: 'Password@123',
        phone: '+91 98765 60002',
        department: hrDeptId,
        designation: 'Engineer',
        joiningDate: '2026-01-01',
      });
    otherEmpId = otherRes.body.data._id;

    const loginRes = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'calemp@test.local', password: 'Password@123' });
    empToken = loginRes.body.data.token;
  });

  test('Default office schedule is Mon-Fri 09:00-18:00 Asia/Kolkata', async () => {
    const res = await request(app)
      .get('/api/holidays/schedule')
      .set('Authorization', `Bearer ${empToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.workingDays).toEqual([1, 2, 3, 4, 5]);
    expect(res.body.data.openTime).toBe('09:00');
    expect(res.body.data.closeTime).toBe('18:00');
    expect(res.body.data.timezone).toBe('Asia/Kolkata');
  });

  test('Admin can update office schedule; validation and employee RBAC enforced', async () => {
    const empAttempt = await request(app)
      .put('/api/holidays/schedule')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ lateGraceMinutes: 30 });
    expect(empAttempt.status).toBe(403);

    const invalidHours = await request(app)
      .put('/api/holidays/schedule')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ openTime: '18:00', closeTime: '09:00' });
    expect(invalidHours.status).toBe(400);

    const validUpdate = await request(app)
      .put('/api/holidays/schedule')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ lateGraceMinutes: 15, fullDayThresholdMinutes: 450, overtimeAfterMinutes: 540 });
    expect(validUpdate.status).toBe(200);
    expect(validUpdate.body.data.lateGraceMinutes).toBe(15);
  });

  test('Late arrival, half-day, early departure, and overtime rules calculate accurately in IST', () => {
    const schedule = {
      openTime: '09:00',
      closeTime: '18:00',
      halfDayOpenTime: '09:00',
      halfDayCloseTime: '13:30',
      lateGraceMinutes: 15,
      earlyDepartureGraceMinutes: 15,
      halfDayThresholdMinutes: 240,
      fullDayThresholdMinutes: 450,
      overtimeAfterMinutes: 540,
    };

    // 09:40 IST (UTC 04:10) -> 40 min late
    const lateIn = evaluateCheckIn(new Date('2027-04-08T04:10:00Z'), schedule, null);
    expect(lateIn.isLate).toBe(true);
    expect(lateIn.lateByMinutes).toBe(40);

    // Checkout at 15:00 IST (UTC 09:30) with 5h net (300m) -> Half Day + Late + Early Out
    const halfOut = evaluateCheckOut(
      new Date('2027-04-08T04:10:00Z'),
      new Date('2027-04-08T09:30:00Z'),
      300 * 60,
      schedule,
      null
    );
    expect(halfOut.status).toBe('Half Day');
    expect(halfOut.isEarlyDeparture).toBe(true);
    expect(halfOut.earlyByMinutes).toBe(180);
    expect(halfOut.overtimeMinutes).toBe(0);
    expect(halfOut.statusReason).toContain('Half Day'.length ? 'below full-day threshold' : '');

    // 09:00 IST -> 19:30 IST with 30m break = 10h net (600m) -> Present + 60m overtime
    const otOut = evaluateCheckOut(
      new Date('2027-04-08T03:30:00Z'),
      new Date('2027-04-08T14:00:00Z'),
      600 * 60,
      schedule,
      null
    );
    expect(otOut.status).toBe('Present');
    expect(otOut.isLate).toBe(false);
    expect(otOut.isEarlyDeparture).toBe(false);
    expect(otOut.overtimeMinutes).toBe(60);
  });

  test('IST year-boundary date calculation maps UTC 2026-12-31T18:45Z to 2027-01-01', () => {
    expect(getISTDateKey('2026-12-31T18:45:00Z')).toBe('2027-01-01');
    expect(getISTDateKey('2026-12-31T18:15:00Z')).toBe('2026-12-31');
  });

  test('Admin manages holidays with Marathi labels; Employee cannot mutate or see drafts', async () => {
    const empCreate = await request(app)
      .post('/api/holidays')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ date: '2027-04-07', nameEn: 'Gudi Padwa', type: 'Full Day Holiday' });
    expect(empCreate.status).toBe(403);

    // Published weekday festival (Wed 07-04-2027)
    const gudi = await request(app)
      .post('/api/holidays')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        date: '2027-04-07',
        nameEn: 'Gudi Padwa',
        nameMr: 'गुढी पाडवा',
        type: 'Full Day Holiday',
        category: 'Official Public Holiday',
        isPublished: true,
        isProvisional: true,
      });
    expect(gudi.status).toBe(201);

    // Duplicate date blocked
    const dup = await request(app)
      .post('/api/holidays')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ date: '2027-04-07', nameEn: 'Duplicate', type: 'Full Day Holiday' });
    expect(dup.status).toBe(409);

    // Published weekend festival (Sat 01-05-2027 Maharashtra Day)
    await request(app)
      .post('/api/holidays')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        date: '2027-05-01',
        nameEn: 'Maharashtra Day',
        nameMr: 'महाराष्ट्र दिन',
        type: 'Full Day Holiday',
        category: 'Official Public Holiday',
        isPublished: true,
      });

    // Special working Saturday (Sat 08-05-2027)
    await request(app)
      .post('/api/holidays')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        date: '2027-05-08',
        nameEn: 'Special Working Saturday',
        type: 'Special Working Day',
        category: 'Special Working Day',
        isPublished: true,
      });

    // Draft (unpublished) holiday
    const draft = await request(app)
      .post('/api/holidays')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        date: '2027-11-15',
        nameEn: 'Internal Draft Day',
        type: 'Full Day Holiday',
        category: 'Company Holiday',
        isPublished: false,
      });
    draftHolidayId = draft.body.data._id;

    // Employee sees ONLY published holidays (3, not 4)
    const empList = await request(app)
      .get('/api/holidays?year=2027')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empList.status).toBe(200);
    expect(empList.body.data.items.length).toBe(3);

    // Publish draft & delete afterward check
    const pub = await request(app)
      .patch(`/api/holidays/${draftHolidayId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isPublished: true });
    expect(pub.status).toBe(200);
    expect(pub.body.data.isPublished).toBe(true);

    const del = await request(app)
      .delete(`/api/holidays/${draftHolidayId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(200);
  });

  test('Full-year 2027 calendar handles weekly offs, weekend overlap non-double-count, special working day & access control', async () => {
    const res = await request(app)
      .get('/api/attendance/calendar?year=2027')
      .set('Authorization', `Bearer ${empToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.days.length).toBe(365);

    const gudiDay = res.body.data.days.find((d) => d.dateKey === '2027-04-07');
    expect(gudiDay.displayDate).toBe('07-04-2027');
    expect(gudiDay.dayType).toBe('Full Day Holiday');
    expect(gudiDay.isPaidHoliday).toBe(true);
    expect(gudiDay.holiday.nameMr).toBe('गुढी पाडवा');

    // Maharashtra Day (Sat 01-05-2027) MUST NOT be double-counted as a paid weekday holiday
    const mhDay = res.body.data.days.find((d) => d.dateKey === '2027-05-01');
    expect(mhDay.isWeeklyOff).toBe(true);
    expect(mhDay.isHolidayOnWeekend).toBe(true);
    expect(mhDay.isPaidHoliday).toBe(false);
    expect(res.body.data.summary.holidays).toBe(1); // Only Gudi Padwa!
    expect(res.body.data.summary.weekendHolidayOverlaps).toBe(1);

    // Special working Saturday overrides Weekly Off
    const specialSat = res.body.data.days.find((d) => d.dateKey === '2027-05-08');
    expect(specialSat.dayType).toBe('Special Working Day');
    expect(specialSat.isWorkingDay).toBe(true);

    // Employee blocked from viewing another employee's calendar
    const forbidden = await request(app)
      .get(`/api/attendance/calendar?year=2027&employee=${otherEmpId}`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(forbidden.status).toBe(403);

    // Admin can view company-wide calendar
    const companyRes = await request(app)
      .get('/api/attendance/calendar?year=2027&month=4&employee=company')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(companyRes.status).toBe(200);
    expect(companyRes.body.data.mode).toBe('company');
    expect(companyRes.body.data.days.length).toBe(30);
  });

  test('Daily, weekly, monthly, and yearly summaries reflect persisted attendance data', async () => {
    const res = await request(app)
      .get('/api/attendance/summary?year=2027&month=4')
      .set('Authorization', `Bearer ${empToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.daily).toBeDefined();
    expect(res.body.data.weekly).toBeDefined();
    expect(res.body.data.monthly).toBeDefined();
    expect(res.body.data.yearly).toBeDefined();
    expect(res.body.data.holidaysCount.yearlyWeekdayHolidays).toBe(1);

    // Employee blocked from another employee's summary
    const denied = await request(app)
      .get(`/api/attendance/summary?employee=${otherEmpId}`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(denied.status).toBe(403);
  });
});

describe('HR Live Attendance Monitoring Dashboard & Export', () => {
  const Holiday = require('../models/Holiday');
  const { getISTDateKey, getISTWorkingDate } = require('../utils/dateUtils');
  let monEmpToken;
  let monEmpId;
  let leaveEmpId;
  let leaveEmpToken;
  let tempSpecialDayId = null;

  beforeAll(async () => {
    // Ensure "today" is an eligible working day even when tests are executed on Saturday/Sunday
    const todayWorking = getISTWorkingDate();
    if ([0, 6].includes(todayWorking.getUTCDay())) {
      const sp = await Holiday.create({
        date: todayWorking,
        year: todayWorking.getUTCFullYear(),
        nameEn: 'Test Special Working Day',
        type: 'Special Working Day',
        category: 'Special Working Day',
        isPublished: true,
      });
      tempSpecialDayId = sp._id;
    }

    const emp1 = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'MON-01',
        fullName: 'Monitor Live Emp',
        email: 'monlive@test.local',
        password: 'Password@123',
        phone: '+91 98765 70001',
        department: hrDeptId,
        designation: 'Developer',
        joiningDate: '2026-01-01',
      });
    monEmpId = emp1.body.data._id;

    const emp2 = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'MON-02',
        fullName: 'Monitor Leave Emp',
        email: 'monleave@test.local',
        password: 'Password@123',
        phone: '+91 98765 70002',
        department: hrDeptId,
        designation: 'QA',
        joiningDate: '2026-01-01',
      });
    leaveEmpId = emp2.body.data._id;

    const l1 = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'monlive@test.local', password: 'Password@123' });
    monEmpToken = l1.body.data.token;

    const l2 = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'monleave@test.local', password: 'Password@123' });
    leaveEmpToken = l2.body.data.token;
  });

  test('Unauthenticated (401) and Employee (403) cannot access HR live monitoring or export', async () => {
    expect((await request(app).get('/api/dashboard/admin/live-monitoring')).status).toBe(401);
    expect((await request(app).get('/api/dashboard/admin/live-monitoring/export')).status).toBe(401);
    expect(
      (
        await request(app)
          .get('/api/dashboard/admin/live-monitoring')
          .set('Authorization', `Bearer ${monEmpToken}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/api/dashboard/admin/live-monitoring/export')
          .set('Authorization', `Bearer ${monEmpToken}`)
      ).status
    ).toBe(403);
  });

  test('HR sees live transitions: Working -> On Break -> Working -> Checked Out with exact break history', async () => {
    // Check in
    await request(app).post('/api/attendance/check-in').set('Authorization', `Bearer ${monEmpToken}`);
    let mon = await request(app)
      .get(`/api/dashboard/admin/live-monitoring?preset=today&employee=${monEmpId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mon.status).toBe(200);
    expect(mon.body.data.timezone).toBe('Asia/Kolkata');
    expect(mon.body.data.cards.currentlyWorking).toBe(1);
    expect(mon.body.data.rows[0].liveStatus).toBe('Present');

    // Break #1
    await request(app).post('/api/attendance/break').set('Authorization', `Bearer ${monEmpToken}`);
    mon = await request(app)
      .get(`/api/dashboard/admin/live-monitoring?preset=today&employee=${monEmpId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mon.body.data.cards.currentlyOnBreak).toBe(1);
    expect(mon.body.data.rows[0].liveStatus).toBe('On Break');
    expect(mon.body.data.rows[0].breakCount).toBe(1);

    // Resume & Break #2 & Resume
    await request(app).post('/api/attendance/resume').set('Authorization', `Bearer ${monEmpToken}`);
    await request(app).post('/api/attendance/break').set('Authorization', `Bearer ${monEmpToken}`);
    await request(app).post('/api/attendance/resume').set('Authorization', `Bearer ${monEmpToken}`);

    // Check out
    await request(app).post('/api/attendance/check-out').set('Authorization', `Bearer ${monEmpToken}`);
    mon = await request(app)
      .get(`/api/dashboard/admin/live-monitoring?preset=today&employee=${monEmpId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mon.body.data.cards.checkedOut).toBe(1);
    expect(mon.body.data.cards.presentToday).toBe(1);
    const row = mon.body.data.rows[0];
    expect(row.liveStatus).toBe('Checked Out');
    expect(row.breakCount).toBe(2);
    expect(row.breaks.length).toBe(2);
    expect(row.netWorkingSeconds).toBe(row.grossWorkingSeconds - row.totalBreakSeconds);
  });

  test('Approved leave and holiday dates are never marked Absent', async () => {
    // Submit and approve leave on a known weekday (Mon 2027-04-05)
    const lv = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${leaveEmpToken}`)
      .send({
        leaveType: 'Casual',
        startDate: '2027-04-05',
        endDate: '2027-04-05',
        reason: 'Approved leave monitoring test.',
      });
    await request(app)
      .patch(`/api/leaves/${lv.body.data._id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Approved' });

    // Custom range covering Mon 2027-04-05 (Leave), Wed 2027-04-07 (Gudi Padwa Holiday), Sat 2027-04-10 (Weekly Off)
    const res = await request(app)
      .get(
        `/api/dashboard/admin/live-monitoring?preset=custom&startDate=2027-04-05&endDate=2027-04-10&employee=${leaveEmpId}`
      )
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);

    const byDate = new Map(res.body.data.rows.map((r) => [r.dateKey, r]));
    expect(byDate.get('2027-04-05').liveStatus).toBe('On Leave');
    expect(byDate.get('2027-04-07').liveStatus).toBe('Holiday');
    expect(byDate.get('2027-04-10').liveStatus).toBe('Holiday');
    expect(byDate.get('2027-04-06').liveStatus).toBe('Not Checked In'); // Future working day is NOT marked Absent

    // Past working day (Thu 2026-12-17) with no attendance record IS marked Absent
    const pastRes = await request(app)
      .get(
        `/api/dashboard/admin/live-monitoring?preset=custom&startDate=2026-12-17&endDate=2026-12-17&employee=${leaveEmpId}`
      )
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pastRes.status).toBe(200);
    expect(pastRes.body.data.rows[0].liveStatus).toBe('Absent');
  });

  test('Filters and CSV export work with proper headers and UTF-8 BOM', async () => {
    const invalidCustom = await request(app)
      .get('/api/dashboard/admin/live-monitoring?preset=custom&startDate=2027-04-10&endDate=2027-04-05')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidCustom.status).toBe(400);

    const csvRes = await request(app)
      .get(`/api/dashboard/admin/live-monitoring/export?preset=today&employee=${monEmpId}&search=Monitor`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.headers['content-disposition']).toContain('attachment;');
    expect(csvRes.text).toContain('Employee ID,Employee Name,Email,Department');
    expect(csvRes.text).toContain('MON-01');
  });

  afterAll(async () => {
    if (tempSpecialDayId) {
      await Holiday.findByIdAndDelete(tempSpecialDayId);
    }
  });
});

describe('Forgot Password OTP, Session Invalidation & Profile Pictures', () => {
  const fs = require('fs');
  const path = require('path');
  const PasswordResetOtp = require('../models/PasswordResetOtp');
  const { getLastTestEmail, clearLastTestEmail } = require('../utils/mailer');
  const { AVATARS_DIR } = require('../utils/avatarUpload');

  let secEmpId;
  let secEmpToken;
  let secOtherEmpId;
  let secAdminToken;
  let uploadedUrl1;
  let uploadedUrl2;

  // Minimal valid 1x1 PNG buffer (real magic bytes!)
  const VALID_PNG_BUFFER = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex'
  );

  // Second distinct valid 1x1 PNG buffer
  const VALID_PNG_BUFFER_2 = Buffer.from(
    '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082',
    'hex'
  );

  beforeAll(async () => {
    clearLastTestEmail();
    await PasswordResetOtp.deleteMany({});

    const e1 = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'SEC-01',
        fullName: 'Security Avatar User',
        email: 'secuser@test.local',
        password: 'OldPassword@1',
        phone: '+91 98765 80001',
        department: hrDeptId,
        designation: 'Security Engineer',
        joiningDate: '2026-01-01',
      });
    secEmpId = e1.body.data._id;

    const e2 = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'SEC-02',
        fullName: 'Other Avatar User',
        email: 'secother@test.local',
        password: 'OtherPassword@1',
        phone: '+91 98765 80002',
        department: hrDeptId,
        designation: 'Analyst',
        joiningDate: '2026-01-01',
      });
    secOtherEmpId = e2.body.data._id;

    const loginRes = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'secuser@test.local', password: 'OldPassword@1' });
    secEmpToken = loginRes.body.data.token;

    const adminLoginRes = await request(app)
      .post('/api/auth/hr/login')
      .send({ identifier: 'admin@test.local', password: 'AdminPassword123' });
    secAdminToken = adminLoginRes.body.data.token;
  });

  test('Forgot password returns generic 200 for unknown email (no account enumeration)', async () => {
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@test.local', portal: 'employee' });
    expect(res.status).toBe(200);
    expect(getLastTestEmail()).toBeNull();
  });

  test('Employee forgot password stores hashed OTP, enforces cooldown, rejects wrong/expired OTP, resets password & invalidates old JWT', async () => {
    // 1. Request OTP
    const req1 = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'secuser@test.local', portal: 'employee' });
    expect(req1.status).toBe(200);
    expect(req1.body.data.otp).toBeUndefined(); // NEVER return OTP in response!

    const mail = getLastTestEmail();
    expect(mail).toBeTruthy();
    expect(mail.otp).toMatch(/^\d{6}$/);

    // Verify OTP is hashed (not plaintext) in MongoDB
    const storedOtp = await PasswordResetOtp.findOne({ email: 'secuser@test.local', usedAt: null });
    expect(storedOtp.otpHash).not.toBe(mail.otp);

    // 2. Resend cooldown enforced (429 within 60s)
    const resendTooSoon = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'secuser@test.local', portal: 'employee' });
    expect(resendTooSoon.status).toBe(429);

    // 3. Cross-portal isolation: cannot verify employee OTP on HR portal
    const crossPortal = await request(app)
      .post('/api/auth/verify-reset-otp')
      .send({ email: 'secuser@test.local', otp: mail.otp, portal: 'hr' });
    expect(crossPortal.status).toBe(400);

    // 4. Incorrect OTP rejected (400)
    const wrongOtp = await request(app)
      .post('/api/auth/verify-reset-otp')
      .send({ email: 'secuser@test.local', otp: mail.otp === '000000' ? '111111' : '000000', portal: 'employee' });
    expect(wrongOtp.status).toBe(400);

    // 5. Expired OTP rejected (400)
    await PasswordResetOtp.findByIdAndUpdate(storedOtp._id, {
      $set: { expiresAt: new Date(Date.now() - 60 * 1000) },
    });
    const expired = await request(app)
      .post('/api/auth/verify-reset-otp')
      .send({ email: 'secuser@test.local', otp: mail.otp, portal: 'employee' });
    expect(expired.status).toBe(400);

    // Restore expiry for valid verification
    await PasswordResetOtp.findByIdAndUpdate(storedOtp._id, {
      $set: { expiresAt: new Date(Date.now() + 5 * 60 * 1000) },
    });

    // 6. Valid OTP returns resetToken
    const verifyOk = await request(app)
      .post('/api/auth/verify-reset-otp')
      .send({ email: 'secuser@test.local', otp: mail.otp, portal: 'employee' });
    expect(verifyOk.status).toBe(200);
    const resetToken = verifyOk.body.data.resetToken;
    expect(resetToken).toBeTruthy();

    // 7. Password mismatch rejected (400)
    const mismatch = await request(app)
      .post('/api/auth/reset-password')
      .send({
        email: 'secuser@test.local',
        resetToken,
        newPassword: 'ResetPassword@2',
        confirmPassword: 'OtherPassword@3',
        portal: 'employee',
      });
    expect(mismatch.status).toBe(400);

    // 8. Reset succeeds
    const resetOk = await request(app)
      .post('/api/auth/reset-password')
      .send({
        email: 'secuser@test.local',
        resetToken,
        newPassword: 'ResetPassword@2',
        confirmPassword: 'ResetPassword@2',
        portal: 'employee',
      });
    expect(resetOk.status).toBe(200);

    // 9. Old JWT is invalidated (401)
    const oldSessionCheck = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${secEmpToken}`);
    expect(oldSessionCheck.status).toBe(401);

    // 10. Old password fails (401); new password succeeds (200)
    const oldLogin = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'secuser@test.local', password: 'OldPassword@1' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'secuser@test.local', password: 'ResetPassword@2' });
    expect(newLogin.status).toBe(200);
    secEmpToken = newLogin.body.data.token;
  });

  test('Admin/HR forgot password & profile change password work independently and invalidate old session', async () => {
    clearLastTestEmail();
    const fp = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'admin@test.local', portal: 'hr' });
    expect(fp.status).toBe(200);
    const mail = getLastTestEmail();
    expect(mail.to).toBe('admin@test.local');

    const v = await request(app)
      .post('/api/auth/verify-reset-otp')
      .send({ email: 'admin@test.local', otp: mail.otp, portal: 'hr' });
    expect(v.status).toBe(200);

    const r = await request(app)
      .post('/api/auth/reset-password')
      .send({
        email: 'admin@test.local',
        resetToken: v.body.data.resetToken,
        newPassword: 'NewAdminPass@2027',
        confirmPassword: 'NewAdminPass@2027',
        portal: 'hr',
      });
    expect(r.status).toBe(200);

    // Old admin token invalidated
    expect(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${secAdminToken}`)).status
    ).toBe(401);

    // Login with new password & change back via /api/auth/change-password
    const relogin = await request(app)
      .post('/api/auth/hr/login')
      .send({ identifier: 'admin@test.local', password: 'NewAdminPass@2027' });
    expect(relogin.status).toBe(200);

    const chg = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${relogin.body.data.token}`)
      .send({
        currentPassword: 'NewAdminPass@2027',
        newPassword: 'AdminPassword123',
        confirmPassword: 'AdminPassword123',
      });
    expect(chg.status).toBe(200);
    expect(chg.body.data.requiresReLogin).toBe(true);

    // Token invalidated after profile password change too
    expect(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${relogin.body.data.token}`)).status
    ).toBe(401);

    // Refresh adminToken for avatar tests
    const restored = await request(app)
      .post('/api/auth/hr/login')
      .send({ identifier: 'admin@test.local', password: 'AdminPassword123' });
    adminToken = restored.body.data.token;
  });

  test('Profile picture upload, replace, HR visibility, validation, permissions & remove work end-to-end', async () => {
    // 1. Reject invalid file extension/MIME
    const badExt = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${secEmpToken}`)
      .attach('avatar', Buffer.from('hello world'), { filename: 'notes.txt', contentType: 'text/plain' });
    expect(badExt.status).toBe(400);

    // 2. Reject spoofed .png with non-PNG bytes
    const spoofed = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${secEmpToken}`)
      .attach('avatar', Buffer.from('not really a png file!'), { filename: 'fake.png', contentType: 'image/png' });
    expect(spoofed.status).toBe(400);

    // 3. Reject file larger than 5 MB
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1024, 0);
    VALID_PNG_BUFFER.copy(oversized);
    const tooBig = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${secEmpToken}`)
      .attach('avatar', oversized, { filename: 'huge.png', contentType: 'image/png' });
    expect(tooBig.status).toBe(400);

    // 4. Employee uploads valid PNG avatar
    const up1 = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${secEmpToken}`)
      .attach('avatar', VALID_PNG_BUFFER, { filename: 'profile.png', contentType: 'image/png' });
    expect(up1.status).toBe(200);
    uploadedUrl1 = up1.body.data.avatarUrl;
    expect(uploadedUrl1).toMatch(/^\/uploads\/avatars\/.+\.png$/);
    expect(fs.existsSync(path.join(AVATARS_DIR, path.basename(uploadedUrl1)))).toBe(true);

    // Static file endpoint serves image bytes
    const imgFetch = await request(app).get(uploadedUrl1);
    expect(imgFetch.status).toBe(200);
    expect(imgFetch.headers['content-type']).toContain('image/png');

    // 5. HR sees avatar across Live Monitoring, Employee Directory, and Department Team list
    const mon = await request(app)
      .get(`/api/dashboard/admin/live-monitoring?preset=today&employee=${secEmpId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mon.body.data.rows[0].employee.avatarUrl).toBe(uploadedUrl1);

    const deptTeam = await request(app)
      .get(`/api/departments/${hrDeptId}/employees`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deptTeam.status).toBe(200);
    const member = deptTeam.body.data.employees.find((e) => e._id === secEmpId);
    expect(member.avatarUrl).toBe(uploadedUrl1);

    // 6. Employee CANNOT modify another employee's avatar (403)
    const crossEmpUpload = await request(app)
      .post(`/api/employees/${secOtherEmpId}/avatar`)
      .set('Authorization', `Bearer ${secEmpToken}`)
      .attach('avatar', VALID_PNG_BUFFER, { filename: 'hack.png', contentType: 'image/png' });
    expect(crossEmpUpload.status).toBe(403);

    const crossEmpDelete = await request(app)
      .delete(`/api/employees/${secOtherEmpId}/avatar`)
      .set('Authorization', `Bearer ${secEmpToken}`);
    expect(crossEmpDelete.status).toBe(403);

    // 7. Change picture -> old file cleaned up, new URL persists after re-login
    const up2 = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${secEmpToken}`)
      .attach('avatar', VALID_PNG_BUFFER_2, { filename: 'new.png', contentType: 'image/png' });
    expect(up2.status).toBe(200);
    uploadedUrl2 = up2.body.data.avatarUrl;
    expect(uploadedUrl2).not.toBe(uploadedUrl1);
    expect(fs.existsSync(path.join(AVATARS_DIR, path.basename(uploadedUrl1)))).toBe(false);
    expect(fs.existsSync(path.join(AVATARS_DIR, path.basename(uploadedUrl2)))).toBe(true);

    const relogin = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'secuser@test.local', password: 'ResetPassword@2' });
    expect(relogin.body.data.user.avatarUrl).toBe(uploadedUrl2);

    // 8. Remove picture -> clears DB field & removes file on disk
    const rm = await request(app)
      .delete('/api/profile/avatar')
      .set('Authorization', `Bearer ${relogin.body.data.token}`);
    expect(rm.status).toBe(200);
    expect(rm.body.data.avatarUrl).toBe('');
    expect(fs.existsSync(path.join(AVATARS_DIR, path.basename(uploadedUrl2)))).toBe(false);
  });
});

describe('Admin Account Management, Force Password Change, Admin Email & Generated Login Safety', () => {
  const { getLastTestEmail, clearLastTestEmail } = require('../utils/mailer');
  const PasswordResetOtp = require('../models/PasswordResetOtp');

  let acctEmpDocId;
  let acctUserId;
  let acctEmpToken;
  let tempPassword;

  beforeAll(async () => {
    clearLastTestEmail();
    await PasswordResetOtp.deleteMany({});

    const createRes = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'ACC-01',
        fullName: 'Rohan Account Test',
        email: 'rohan@gmail.com',
        password: 'InitialPassword@1',
        phone: '+91 98765 90001',
        department: hrDeptId,
        designation: 'Engineer',
        joiningDate: '2026-01-01',
      });
    acctEmpDocId = createRes.body.data._id;

    // Simulate migrated generated login identifier with separate verifiedEmail
    const empDoc = await Employee.findById(acctEmpDocId);
    acctUserId = empDoc.user.toString();
    await User.findByIdAndUpdate(acctUserId, {
      $set: {
        username: 'rohan@gmail.com',
        isGeneratedLogin: true,
        verifiedEmail: 'rohan.real@company.org',
        emailVerified: true,
      },
    });

    const empLogin = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'rohan@gmail.com', password: 'InitialPassword@1' });
    acctEmpToken = empLogin.body.data.token;
  });

  test('Employee (403) and unauthenticated (401) cannot access /api/accounts', async () => {
    expect((await request(app).get('/api/accounts')).status).toBe(401);
    expect(
      (await request(app).get('/api/accounts').set('Authorization', `Bearer ${acctEmpToken}`)).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/accounts/${acctUserId}/reset-password`)
          .set('Authorization', `Bearer ${acctEmpToken}`)
      ).status
    ).toBe(403);
  });

  test('Admin lists accounts without exposing passwords, resets temp password, revokes old JWT & enforces forcePasswordChange', async () => {
    const listRes = await request(app)
      .get('/api/accounts?search=rohan')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    const item = listRes.body.data.items.find((i) => i.userId === acctUserId);
    expect(item).toBeTruthy();
    expect(item.loginEmail).toBe('rohan@gmail.com');
    expect(item.verifiedEmail).toBe('rohan.real@company.org');
    expect(item.isGeneratedLogin).toBe(true);
    expect(item.password).toBeUndefined();
    expect(item.passwordHash).toBeUndefined();

    // Reset password -> returns one-time temp password, sets forcePasswordChange = true, revokes old JWT
    const resetRes = await request(app)
      .post(`/api/accounts/${acctUserId}/reset-password`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resetRes.status).toBe(200);
    tempPassword = resetRes.body.data.temporaryPassword;
    expect(tempPassword).toBeTruthy();
    expect(tempPassword.length).toBeGreaterThanOrEqual(12);
    expect(resetRes.body.data.forcePasswordChange).toBe(true);

    // Old JWT is immediately revoked (401)
    expect(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${acctEmpToken}`)).status
    ).toBe(401);

    // Old password fails (401)
    expect(
      (
        await request(app)
          .post('/api/auth/employee/login')
          .send({ identifier: 'rohan@gmail.com', password: 'InitialPassword@1' })
      ).status
    ).toBe(401);

    // Temp password logs in with forcePasswordChange: true
    const tempLogin = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'rohan@gmail.com', password: tempPassword });
    expect(tempLogin.status).toBe(200);
    expect(tempLogin.body.data.user.forcePasswordChange).toBe(true);

    // Changing password clears forcePasswordChange back to false
    const chg = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${tempLogin.body.data.token}`)
      .send({
        currentPassword: tempPassword,
        newPassword: 'ChosenUserPass@9',
        confirmPassword: 'ChosenUserPass@9',
      });
    expect(chg.status).toBe(200);

    const afterLogin = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'rohan@gmail.com', password: 'ChosenUserPass@9' });
    expect(afterLogin.status).toBe(200);
    expect(afterLogin.body.data.user.forcePasswordChange).toBe(false);
    acctEmpToken = afterLogin.body.data.token;
  });

  test('Admin deactivating account immediately revokes JWT and blocks login; reactivation restores it', async () => {
    const deact = await request(app)
      .patch(`/api/accounts/${acctUserId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deact.status).toBe(200);

    // Old token fails immediately with 403 (account deactivated)
    expect(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${acctEmpToken}`)).status
    ).toBe(403);

    // Login blocked while inactive
    expect(
      (
        await request(app)
          .post('/api/auth/employee/login')
          .send({ identifier: 'rohan@gmail.com', password: 'ChosenUserPass@9' })
      ).status
    ).toBe(403);

    // Reactivate
    const react = await request(app)
      .patch(`/api/accounts/${acctUserId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true });
    expect(react.status).toBe(200);

    const okLogin = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'rohan@gmail.com', password: 'ChosenUserPass@9' });
    expect(okLogin.status).toBe(200);
    acctEmpToken = okLogin.body.data.token;
  });

  test('forgotPassword refuses generated placeholder login email and sends OTP only to verifiedEmail', async () => {
    clearLastTestEmail();
    // Attempt OTP using generated login identifier (must NOT email unverified placeholder)
    const genAttempt = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'rohan@gmail.com', portal: 'employee' });
    expect(genAttempt.status).toBe(200); // generic anti-enumeration response
    expect(getLastTestEmail()).toBeNull();

    // Attempt OTP using verifiedEmail (must send OTP to rohan.real@company.org)
    const realAttempt = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'rohan.real@company.org', portal: 'employee' });
    expect(realAttempt.status).toBe(200);
    const mail = getLastTestEmail();
    expect(mail).toBeTruthy();
    expect(mail.to).toBe('rohan.real@company.org');
  });

  test('Admin can update login email with currentPassword; duplicate rejected; Employee cannot change email', async () => {
    // Employee sending adminEmail is ignored
    const empTry = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${acctEmpToken}`)
      .send({ adminEmail: 'hijack@test.local', currentPassword: 'ChosenUserPass@9' });
    expect(empTry.status).toBe(200);
    expect(empTry.body.data.user.email).toBe('rohan@gmail.com');

    // Admin without currentPassword -> 400
    const missingPw = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ adminEmail: 'admin-updated@test.local' });
    expect(missingPw.status).toBe(400);

    // Admin wrong password -> 401
    const wrongPw = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ adminEmail: 'admin-updated@test.local', currentPassword: 'WrongPassword!' });
    expect(wrongPw.status).toBe(401);

    // Admin duplicate email -> 409
    const dupEmail = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ adminEmail: 'rohan@gmail.com', currentPassword: 'AdminPassword123' });
    expect(dupEmail.status).toBe(409);

    // Admin valid change & revert back to admin@test.local
    const ok = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ adminEmail: 'admin-updated@test.local', currentPassword: 'AdminPassword123' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.email).toBe('admin-updated@test.local');

    const revert = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ adminEmail: 'admin@test.local', currentPassword: 'AdminPassword123' });
    expect(revert.status).toBe(200);
    expect(revert.body.data.user.email).toBe('admin@test.local');
  });
});

describe('Progressive Login Rate-Limiting & Lockout (5m -> 15m -> 30m cap)', () => {
  const LoginAttempt = require('../models/LoginAttempt');
  let rlEmpEmail;
  let rlEmpMobile;
  let rlEmpUserId;
  let rlEmpHashBefore;
  let rlAdminHashBefore;

  beforeAll(async () => {
    await LoginAttempt.deleteMany({});
    const empRes = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'RL-01',
        fullName: 'Rate Limit Tester',
        email: 'ratelimit@test.local',
        password: 'ValidPassword@1',
        phone: '+91 98765 44444',
        department: hrDeptId,
        designation: 'QA Engineer',
        joiningDate: '2026-01-01',
      });
    expect(empRes.status).toBe(201);
    const empUser = await User.findOne({ email: 'ratelimit@test.local' }).select('+password');
    rlEmpEmail = empUser.email;
    rlEmpMobile = empUser.mobile;
    rlEmpUserId = empUser._id.toString();
    rlEmpHashBefore = empUser.password;

    const adminUser = await User.findOne({ email: 'admin@test.local' }).select('+password');
    rlAdminHashBefore = adminUser.password;
  });

  const expireLocksFor = async (userId, email, mobile) => {
    const past = new Date(Date.now() - 1000);
    await LoginAttempt.updateMany(
      { key: { $in: [`user:${userId}`, `id:${email}`, ...(mobile ? [`id:${mobile}`] : [])] } },
      { $set: { lockedUntil: past } }
    );
    // Keep shared loopback IP bucket fresh while testing per-account progressive escalation
    await LoginAttempt.deleteMany({ key: /^ip:/ });
  };

  test('Employee: 4 failed attempts return 401 with countdown hint; 5th triggers 5-min lockout (429 + IST)', async () => {
    for (let i = 1; i <= 4; i += 1) {
      const res = await request(app)
        .post('/api/auth/employee/login')
        .send({ identifier: rlEmpEmail, password: 'WrongPassword!' });
      expect(res.status).toBe(401);
      expect(res.body.attemptsRemaining).toBe(5 - i);
    }

    // 5th failed attempt triggers Tier 1 (5 minutes)
    const lockRes = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: rlEmpEmail, password: 'WrongPassword!' });
    expect(lockRes.status).toBe(429);
    expect(lockRes.headers['retry-after']).toBeDefined();
    expect(lockRes.body.message).toMatch(/^Too many failed attempts\. Please try again in 0[45]:\d{2}\.$/);
    expect(lockRes.body.lockout.isLocked).toBe(true);
    expect(lockRes.body.lockout.lockoutLevel).toBe(1);
    expect(lockRes.body.lockout.lockoutMinutes).toBe(5);
    expect(lockRes.body.lockout.unlocksAtIST).toContain('IST');

    // Even the CORRECT password is blocked while locked out
    const blockedValid = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: rlEmpEmail, password: 'ValidPassword@1' });
    expect(blockedValid.status).toBe(429);

    // Bypass protection: switching from email to mobile number is STILL locked out (429)
    const mobileBypass = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: rlEmpMobile, password: 'ValidPassword@1' });
    expect(mobileBypass.status).toBe(429);
  });

  test('Progressive escalation: 5m -> 15m -> 30m -> capped at 30m (never permanent)', async () => {
    // Expire Tier 1 (5m), fail 5 more times -> Tier 2 (15m)
    await expireLocksFor(rlEmpUserId, rlEmpEmail, rlEmpMobile);
    let lastRes;
    for (let i = 0; i < 5; i += 1) {
      lastRes = await request(app)
        .post('/api/auth/employee/login')
        .send({ identifier: rlEmpEmail, password: 'WrongPassword!' });
    }
    expect(lastRes.status).toBe(429);
    expect(lastRes.body.lockout.lockoutLevel).toBe(2);
    expect(lastRes.body.lockout.lockoutMinutes).toBe(15);
    expect(lastRes.body.message).toMatch(/^Too many failed attempts\. Please try again in 1[45]:\d{2}\.$/);

    // Expire Tier 2 (15m), fail 5 more times -> Tier 3 (30m)
    await expireLocksFor(rlEmpUserId, rlEmpEmail, rlEmpMobile);
    for (let i = 0; i < 5; i += 1) {
      lastRes = await request(app)
        .post('/api/auth/employee/login')
        .send({ identifier: rlEmpEmail, password: 'WrongPassword!' });
    }
    expect(lastRes.status).toBe(429);
    expect(lastRes.body.lockout.lockoutLevel).toBe(3);
    expect(lastRes.body.lockout.lockoutMinutes).toBe(30);
    expect(lastRes.body.message).toMatch(/^Too many failed attempts\. Please try again in (29|30):\d{2}\.$/);

    // Expire Tier 3 (30m), fail 5 more times -> stays capped at 30m (never permanent!)
    await expireLocksFor(rlEmpUserId, rlEmpEmail, rlEmpMobile);
    for (let i = 0; i < 5; i += 1) {
      lastRes = await request(app)
        .post('/api/auth/employee/login')
        .send({ identifier: rlEmpEmail, password: 'WrongPassword!' });
    }
    expect(lastRes.status).toBe(429);
    expect(lastRes.body.lockout.lockoutLevel).toBe(3);
    expect(lastRes.body.lockout.lockoutMinutes).toBe(30);
  });

  test('Successful login after lockout expiry resets failures & escalation back to Tier 1 (5m)', async () => {
    await expireLocksFor(rlEmpUserId, rlEmpEmail, rlEmpMobile);
    const okRes = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: rlEmpEmail, password: 'ValidPassword@1' });
    expect(okRes.status).toBe(200);

    // Verify next burst of 5 failures starts back at 5 minutes (NOT 30 minutes!)
    let lockAgain;
    for (let i = 0; i < 5; i += 1) {
      lockAgain = await request(app)
        .post('/api/auth/employee/login')
        .send({ identifier: rlEmpEmail, password: 'WrongPassword!' });
    }
    expect(lockAgain.status).toBe(429);
    expect(lockAgain.body.lockout.lockoutLevel).toBe(1);
    expect(lockAgain.body.lockout.lockoutMinutes).toBe(5);
  });

  test('10-minute attempt window expiry resets consecutive failed count cleanly', async () => {
    await LoginAttempt.deleteMany({});
    for (let i = 0; i < 4; i += 1) {
      await request(app)
        .post('/api/auth/employee/login')
        .send({ identifier: rlEmpEmail, password: 'WrongPassword!' });
    }
    // Simulate > 10 minutes passing without triggering lockout
    const elevenMinsAgo = new Date(Date.now() - 11 * 60 * 1000);
    await LoginAttempt.updateMany(
      { key: { $in: [`user:${rlEmpUserId}`, `id:${rlEmpEmail}`] } },
      { $set: { windowStartAt: elevenMinsAgo } }
    );
    const nextFail = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: rlEmpEmail, password: 'WrongPassword!' });
    expect(nextFail.status).toBe(401);
    expect(nextFail.body.attemptsRemaining).toBe(4);
  });

  test('Admin HR login enforces the same 5-attempt lockout & leaves hashes untouched', async () => {
    await LoginAttempt.deleteMany({});
    const adminUser = await User.findOne({ email: 'admin@test.local' }).select('+password');

    for (let i = 1; i <= 4; i += 1) {
      const r = await request(app)
        .post('/api/auth/hr/login')
        .send({ identifier: 'admin@test.local', password: 'WrongAdminPassword!' });
      expect(r.status).toBe(401);
    }

    const adminLock = await request(app)
      .post('/api/auth/hr/login')
      .send({ identifier: 'admin@test.local', password: 'WrongAdminPassword!' });
    expect(adminLock.status).toBe(429);
    expect(adminLock.body.lockout.lockoutMinutes).toBe(5);
    expect(adminLock.body.lockout.unlocksAtIST).toContain('IST');

    // Expire and recover with real password
    await expireLocksFor(adminUser._id.toString(), 'admin@test.local', adminUser.mobile);
    const recover = await request(app)
      .post('/api/auth/hr/login')
      .send({ identifier: 'admin@test.local', password: 'AdminPassword123' });
    expect(recover.status).toBe(200);

    // Verify existing emails & bcrypt hashes were NEVER modified by lockout logic
    const empAfter = await User.findById(rlEmpUserId).select('+password');
    const adminAfter = await User.findById(adminUser._id).select('+password');
    expect(empAfter.email).toBe(rlEmpEmail);
    expect(empAfter.password).toBe(rlEmpHashBefore);
    expect(adminAfter.email).toBe('admin@test.local');
    expect(adminAfter.password).toBe(rlAdminHashBefore);
  });

  test('HR/Admin password reset clears active lockout, hashes with bcrypt, allows case-insensitive login, rejects old password, and isolates other accounts', async () => {
    await LoginAttempt.deleteMany({});

    // Save another employee's hash to prove Admin reset NEVER modifies other accounts
    const otherEmpBefore = await User.findOne({ email: 'secuser@test.local' }).select('+password');
    expect(otherEmpBefore).toBeTruthy();

    // 1. Trigger 5-minute lockout on rlEmpEmail
    for (let i = 0; i < 5; i += 1) {
      await request(app)
        .post('/api/auth/employee/login')
        .send({ identifier: rlEmpEmail, password: 'WrongPassword!' });
    }
    const lockedCheck = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: rlEmpEmail, password: 'ValidPassword@1' });
    expect(lockedCheck.status).toBe(429);

    // 2. HR/Admin resets ONLY rlEmpUserId's password
    const resetRes = await request(app)
      .post(`/api/accounts/${rlEmpUserId}/reset-password`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.lockoutCleared).toBe(true);
    const newTempPw = resetRes.body.data.temporaryPassword;
    expect(newTempPw).toBeTruthy();

    // 3. Verify MongoDB stores ONLY a bcrypt hash (never plaintext)
    const rlAfter = await User.findById(rlEmpUserId).select('+password');
    expect(rlAfter.password).toMatch(/^\$2[ab]\$/);
    expect(rlAfter.password).not.toBe(newTempPw);

    // 4. Verify lockout records for rlEmpUserId were cleared
    const remainingLocks = await LoginAttempt.find({
      key: { $in: [`user:${rlEmpUserId}`, `id:${rlEmpEmail}`] },
    });
    expect(remainingLocks.length).toBe(0);

    // 5. Employee logs in IMMEDIATELY using mixed-case email + new temp password -> 200
    const loginNew = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: rlEmpEmail.toUpperCase(), password: newTempPw });
    expect(loginNew.status).toBe(200);
    expect(loginNew.body.data.token).toBeTruthy();

    // 6. Old password NO LONGER works -> 401
    const loginOld = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: rlEmpEmail, password: 'ValidPassword@1' });
    expect(loginOld.status).toBe(401);

    // 7. Other employee account hash is completely untouched
    const otherEmpAfter = await User.findOne({ email: 'secuser@test.local' }).select('+password');
    expect(otherEmpAfter.password).toBe(otherEmpBefore.password);
  });
});

describe('Holiday & Weekly-Off Attendance Logic (HR Marked Present – Holiday vs Worked on Holiday vs Special Working Day)', () => {
  const Holiday = require('../models/Holiday');
  const Attendance = require('../models/Attendance');
  let holEmp1Id;
  let holEmp2Id;
  let holEmp3Id;
  let holEmp1Token;
  let holEmp2Token;

  beforeAll(async () => {
    const e1 = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'HOL-01',
        fullName: 'Holiday HR Marked',
        email: 'hol1@test.local',
        password: 'Password@123',
        phone: '+91 98765 55001',
        department: hrDeptId,
        designation: 'Analyst',
        joiningDate: '2026-01-01',
      });
    holEmp1Id = e1.body.data._id;

    const e2 = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'HOL-02',
        fullName: 'Holiday Worked Live',
        email: 'hol2@test.local',
        password: 'Password@123',
        phone: '+91 98765 55002',
        department: hrDeptId,
        designation: 'Developer',
        joiningDate: '2026-01-01',
      });
    holEmp2Id = e2.body.data._id;

    const e3 = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'HOL-03',
        fullName: 'Holiday HR Absent',
        email: 'hol3@test.local',
        password: 'Password@123',
        phone: '+91 98765 55003',
        department: hrDeptId,
        designation: 'QA',
        joiningDate: '2026-01-01',
      });
    holEmp3Id = e3.body.data._id;

    const l1 = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'hol1@test.local', password: 'Password@123' });
    holEmp1Token = l1.body.data.token;

    const l2 = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'hol2@test.local', password: 'Password@123' });
    holEmp2Token = l2.body.data.token;
  });

  test('Saturday weekly holiday distinguishes HR Marked Present – Holiday, Worked on Holiday, and preserves HR Absent without penalty', async () => {
    // Saturday 2026-12-26 (isolated from earlier "today" tests)
    const satDate = new Date('2026-12-26T00:00:00.000Z');

    // 1. HR manually marks HOL-01 Present (no live checkInAt)
    const hrPresent = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employee: holEmp1Id,
        date: '2026-12-26',
        status: 'Present',
        checkInTime: '09:30',
        checkOutTime: '18:00',
        notes: 'Manual HR entry on Saturday',
      });
    expect(hrPresent.status).toBe(201);

    const adminDoc = await User.findOne({ email: 'admin@test.local' });

    // 2. HOL-02 actually checked in and worked on Saturday (live checkInAt/checkOutAt)
    await Attendance.create({
      employee: holEmp2Id,
      date: satDate,
      status: 'Present',
      sessionState: 'Completed',
      checkInAt: new Date('2026-12-26T04:00:00Z'),
      checkOutAt: new Date('2026-12-26T12:00:00Z'),
      checkInTime: '09:30',
      checkOutTime: '17:30',
      totalDurationSeconds: 28800,
      totalBreakSeconds: 0,
      netWorkingSeconds: 28800,
      markedBy: adminDoc._id,
    });

    // 3. HR manually marked HOL-03 Absent on Saturday
    await Attendance.create({
      employee: holEmp3Id,
      date: satDate,
      status: 'Absent',
      sessionState: 'Completed',
      markedBy: adminDoc._id,
    });

    // Check Live Monitoring for Saturday 2026-12-26
    const mon = await request(app)
      .get('/api/dashboard/admin/live-monitoring?preset=custom&startDate=2026-12-26&endDate=2026-12-26')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mon.status).toBe(200);
    expect(mon.body.data.singleDayMeta.isWeeklyOff).toBe(true);
    // Normal Present & Absent MUST be 0 on a weekly holiday!
    expect(mon.body.data.cards.presentToday).toBe(0);
    expect(mon.body.data.cards.absentToday).toBe(0);
    expect(mon.body.data.cards.workedOnHoliday).toBe(1);
    expect(mon.body.data.cards.hrMarkedPresentHoliday).toBe(1);
    expect(mon.body.data.cards.hrMarkedAbsentHoliday).toBe(1);

    const row1 = mon.body.data.rows.find((r) => r.employee._id === holEmp1Id);
    const row2 = mon.body.data.rows.find((r) => r.employee._id === holEmp2Id);
    const row3 = mon.body.data.rows.find((r) => r.employee._id === holEmp3Id);
    expect(row1.liveStatus).toBe('HR Marked Present – Holiday');
    expect(row2.liveStatus).toBe('Worked on Holiday');
    expect(row2.netWorkingSeconds).toBe(28800);
    expect(row3.liveStatus).toBe('Holiday');

    // Check CSV export consistency
    const csv = await request(app)
      .get('/api/dashboard/admin/live-monitoring/export?preset=custom&startDate=2026-12-26&endDate=2026-12-26')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('HR Marked Present – Holiday');
    expect(csv.text).toContain('Worked on Holiday');

    // Check Employee attendance history & dashboard consistency
    const my1 = await request(app)
      .get('/api/attendance/my?startDate=2026-12-26&endDate=2026-12-26')
      .set('Authorization', `Bearer ${holEmp1Token}`);
    expect(my1.status).toBe(200);
    expect(my1.body.data.records[0].status).toBe('Present'); // Raw DB status preserved!
    expect(my1.body.data.records[0].displayStatus).toBe('HR Marked Present – Holiday');
    expect(my1.body.data.summary.hrMarkedPresentHoliday).toBe(1);
    expect(my1.body.data.summary.present).toBe(0);

    const my2 = await request(app)
      .get('/api/attendance/my?startDate=2026-12-26&endDate=2026-12-26')
      .set('Authorization', `Bearer ${holEmp2Token}`);
    expect(my2.status).toBe(200);
    expect(my2.body.data.records[0].displayStatus).toBe('Worked on Holiday');
    expect(my2.body.data.summary.workedOnHoliday).toBe(1);
    expect(my2.body.data.summary.present).toBe(0);
  });

  test('Special Working Day on Sunday applies normal Present/Absent rules', async () => {
    // Sunday 2026-12-27 declared as Special Working Day
    await Holiday.create({
      date: new Date('2026-12-27T00:00:00.000Z'),
      year: 2026,
      nameEn: 'Special Working Sunday',
      type: 'Special Working Day',
      category: 'Special Working Day',
      isPublished: true,
    });

    await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employee: holEmp1Id,
        date: '2026-12-27',
        status: 'Present',
        checkInTime: '09:00',
        checkOutTime: '18:00',
      });

    const mon = await request(app)
      .get(`/api/dashboard/admin/live-monitoring?preset=custom&startDate=2026-12-27&endDate=2026-12-27&employee=${holEmp1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mon.status).toBe(200);
    expect(mon.body.data.singleDayMeta.dayType).toBe('Special Working Day');
    expect(mon.body.data.cards.presentToday).toBe(1);
    expect(mon.body.data.cards.hrMarkedPresentHoliday).toBe(0);
    expect(mon.body.data.rows[0].liveStatus).toBe('Checked Out');
  });

  test('Published company holiday on a weekday separates HR Marked Present – Holiday and Worked on Holiday', async () => {
    // Monday 2026-12-28 declared as Full Day Company Holiday
    await Holiday.create({
      date: new Date('2026-12-28T00:00:00.000Z'),
      year: 2026,
      nameEn: 'Annual Foundation Day',
      type: 'Full Day Holiday',
      category: 'Company Holiday',
      isPublished: true,
    });

    await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employee: holEmp1Id,
        date: '2026-12-28',
        status: 'Present',
        checkInTime: '09:30',
        checkOutTime: '18:00',
      });

    const mon = await request(app)
      .get(`/api/dashboard/admin/live-monitoring?preset=custom&startDate=2026-12-28&endDate=2026-12-28&employee=${holEmp1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mon.status).toBe(200);
    expect(mon.body.data.singleDayMeta.isPaidHoliday).toBe(true);
    expect(mon.body.data.cards.presentToday).toBe(0);
    expect(mon.body.data.cards.absentToday).toBe(0);
    expect(mon.body.data.cards.hrMarkedPresentHoliday).toBe(1);
    expect(mon.body.data.rows[0].liveStatus).toBe('HR Marked Present – Holiday');
  });
});

describe('Salary & Payroll Management (Structures, Revisions, Monthly Payroll, PDF Payslips, Reports & RBAC)', () => {
  let payEmp1Id;
  let payEmp2Id;
  let payEmp1Token;
  let payEmp2Token;
  let payroll1Id;

  beforeAll(async () => {
    const e1 = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'PAY-01',
        fullName: 'Payroll Emp One',
        email: 'pay1@test.local',
        password: 'Password@123',
        phone: '+91 98765 66001',
        department: hrDeptId,
        designation: 'Senior Engineer',
        joiningDate: '2026-01-01',
      });
    payEmp1Id = e1.body.data._id;

    const e2 = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'PAY-02',
        fullName: 'Payroll Emp Two',
        email: 'pay2@test.local',
        password: 'Password@123',
        phone: '+91 98765 66002',
        department: hrDeptId,
        designation: 'Designer',
        joiningDate: '2026-01-01',
      });
    payEmp2Id = e2.body.data._id;

    const l1 = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'pay1@test.local', password: 'Password@123' });
    payEmp1Token = l1.body.data.token;

    const l2 = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: 'pay2@test.local', password: 'Password@123' });
    payEmp2Token = l2.body.data.token;
  });

  test('Unauthenticated (401) and Employee (403) cannot access Admin salary/payroll/reports/export APIs', async () => {
    expect((await request(app).get('/api/payroll/salaries')).status).toBe(401);
    expect((await request(app).get('/api/payroll/my')).status).toBe(401);
    expect(
      (await request(app).get('/api/payroll/salaries').set('Authorization', `Bearer ${payEmp1Token}`)).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .put(`/api/payroll/salaries/${payEmp1Id}`)
          .set('Authorization', `Bearer ${payEmp1Token}`)
          .send({ basicSalary: 50000, effectiveDate: '2026-12-01' })
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/payroll/generate')
          .set('Authorization', `Bearer ${payEmp1Token}`)
          .send({ mode: 'all', month: 12, year: 2026 })
      ).status
    ).toBe(403);
    expect(
      (await request(app).get('/api/payroll/reports').set('Authorization', `Bearer ${payEmp1Token}`)).status
    ).toBe(403);
    expect(
      (await request(app).get('/api/payroll/reports/export').set('Authorization', `Bearer ${payEmp1Token}`)).status
    ).toBe(403);
  });

  test('Admin configures and revises salary structure with auto-calculated Gross/Net and audit history', async () => {
    // Rejects deductions > gross
    const invalid = await request(app)
      .put(`/api/payroll/salaries/${payEmp1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        basicSalary: 10000,
        hra: 2000,
        deductions: 15000,
        effectiveDate: '2026-11-01',
      });
    expect(invalid.status).toBe(400);

    // Create initial salary: 50000 + 15000 + 5000 + 2000 = 72000 gross; - 3000 = 69000 net
    const createSal = await request(app)
      .put(`/api/payroll/salaries/${payEmp1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        basicSalary: 50000,
        hra: 15000,
        otherAllowances: 5000,
        bonus: 2000,
        deductions: 3000,
        effectiveDate: '2026-11-01',
        remarks: 'Initial package',
      });
    expect(createSal.status).toBe(201);
    expect(createSal.body.data.salary.grossSalary).toBe(72000);
    expect(createSal.body.data.salary.netSalary).toBe(69000);
    expect(createSal.body.data.salary.revisions.length).toBe(1);

    // Update salary -> revision history grows to 2
    const updateSal = await request(app)
      .put(`/api/payroll/salaries/${payEmp1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        basicSalary: 55000,
        hra: 15000,
        otherAllowances: 5000,
        bonus: 5000,
        deductions: 4000,
        effectiveDate: '2026-12-01',
        remarks: 'Performance increment',
      });
    expect(updateSal.status).toBe(200);
    expect(updateSal.body.data.salary.grossSalary).toBe(80000);
    expect(updateSal.body.data.salary.netSalary).toBe(76000);
    expect(updateSal.body.data.salary.revisions.length).toBe(2);

    // Configure salary for Employee 2 as well
    const sal2 = await request(app)
      .put(`/api/payroll/salaries/${payEmp2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        basicSalary: 40000,
        hra: 10000,
        otherAllowances: 2000,
        bonus: 0,
        deductions: 2000,
        effectiveDate: '2026-12-01',
      });
    expect(sal2.status).toBe(201);
    expect(sal2.body.data.salary.netSalary).toBe(50000);
  });

  test('Monthly payroll generation prevents duplicates, tracks Pending -> Processed -> Paid & audit trail', async () => {
    // Generate single for Employee 1 (Dec 2026)
    const gen1 = await request(app)
      .post('/api/payroll/generate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mode: 'single', employeeId: payEmp1Id, month: 12, year: 2026 });
    expect(gen1.status).toBe(201);
    expect(gen1.body.data.grossSalary).toBe(80000);
    expect(gen1.body.data.netPayableSalary).toBe(76000);
    expect(gen1.body.data.status).toBe('Pending');
    payroll1Id = gen1.body.data._id;

    // Duplicate single blocked (409)
    const dupSingle = await request(app)
      .post('/api/payroll/generate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mode: 'single', employeeId: payEmp1Id, month: 12, year: 2026 });
    expect(dupSingle.status).toBe(409);

    // Bulk generate for Dec 2026 creates Employee 2 and skips Employee 1
    const bulk = await request(app)
      .post('/api/payroll/generate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mode: 'all', month: 12, year: 2026 });
    expect(bulk.status).toBe(201);
    expect(bulk.body.data.createdCount).toBeGreaterThanOrEqual(1);
    expect(bulk.body.data.skippedCount).toBeGreaterThanOrEqual(1);

    // Marking Paid without paymentReference -> 400
    const missingRef = await request(app)
      .patch(`/api/payroll/records/${payroll1Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Paid', paymentDate: '2026-12-31' });
    expect(missingRef.status).toBe(400);

    // Pending -> Processed -> Paid with paymentDate & reference
    const proc = await request(app)
      .patch(`/api/payroll/records/${payroll1Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Processed' });
    expect(proc.status).toBe(200);
    expect(proc.body.data.status).toBe('Processed');

    const paid = await request(app)
      .patch(`/api/payroll/records/${payroll1Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Paid', paymentDate: '2026-12-31', paymentReference: 'UTR-PAY-1001' });
    expect(paid.status).toBe(200);
    expect(paid.body.data.status).toBe('Paid');
    expect(paid.body.data.paymentReference).toBe('UTR-PAY-1001');
    expect(paid.body.data.auditHistory.length).toBeGreaterThanOrEqual(3);
  });

  test('Employee views ONLY own salary, downloads real PDF payslip, and is blocked (403) from other employee payslip', async () => {
    const my1 = await request(app)
      .get('/api/payroll/my')
      .set('Authorization', `Bearer ${payEmp1Token}`);
    expect(my1.status).toBe(200);
    expect(my1.body.data.salary.netSalary).toBe(76000);
    expect(my1.body.data.payrolls.length).toBe(1);
    expect(my1.body.data.payrolls[0]._id).toBe(payroll1Id);

    // Own PDF payslip succeeds with real %PDF- signature
    const pdfRes = await request(app)
      .get(`/api/payroll/records/${payroll1Id}/payslip`)
      .set('Authorization', `Bearer ${payEmp1Token}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.slice(0, 5).toString('utf8')).toBe('%PDF-');

    // Employee 2 CANNOT download Employee 1's payslip (403)
    const crossPdf = await request(app)
      .get(`/api/payroll/records/${payroll1Id}/payslip`)
      .set('Authorization', `Bearer ${payEmp2Token}`);
    expect(crossPdf.status).toBe(403);
  });

  test('Payroll reports and CSV export return accurate totals and department breakdown', async () => {
    const rep = await request(app)
      .get('/api/payroll/reports?month=12&year=2026')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rep.status).toBe(200);
    expect(rep.body.data.totals.totalNetPayable).toBe(126000); // 76000 + 50000
    expect(rep.body.data.departmentExpense.length).toBeGreaterThanOrEqual(1);
    expect(rep.body.data.monthlySummary[0].paidCount).toBe(1);

    const csv = await request(app)
      .get('/api/payroll/reports/export?month=12&year=2026')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('PAY-01');
    expect(csv.text).toContain('UTR-PAY-1001');
  });
});

describe('Net Working Hours Calculation (Live, Active Break, Multi-Break, Manual HR & Holiday Rules)', () => {
  const { computeAttendanceMetrics } = require('../utils/dateUtils');

  test('Computes live net working hours for active session and subtracts completed + active breaks', () => {
    const checkInAt = new Date('2026-12-22T03:30:00Z'); // 09:00 AM IST
    const nowDuringBreak = new Date('2026-12-22T08:00:00Z'); // 01:30 PM IST (4h 30m gross)

    const metrics = computeAttendanceMetrics(
      {
        checkInAt,
        sessionState: 'On Break',
        breaks: [
          // Completed 15m break
          {
            startTime: new Date('2026-12-22T05:30:00Z'),
            endTime: new Date('2026-12-22T05:45:00Z'),
            durationSeconds: 900,
          },
          // Active 30m break up to nowDuringBreak
          {
            startTime: new Date('2026-12-22T07:30:00Z'),
            endTime: null,
          },
        ],
      },
      nowDuringBreak
    );

    expect(metrics.hasWorkingHours).toBe(true);
    expect(metrics.totalDurationSeconds).toBe(4.5 * 3600);
    expect(metrics.totalBreakSeconds).toBe(45 * 60);
    expect(metrics.currentBreakSeconds).toBe(30 * 60);
    expect(metrics.netWorkingSeconds).toBe(3 * 3600 + 45 * 60); // 3h 45m
  });

  test('Manual HR Present without timestamps returns hasWorkingHours=false (Not Recorded); manual HR with timestamps computes on working day but NOT on holiday', () => {
    const manualNoTimes = computeAttendanceMetrics({
      status: 'Present',
      checkInTime: '',
      checkOutTime: '',
    });
    expect(manualNoTimes.hasWorkingHours).toBe(false);
    expect(manualNoTimes.netWorkingSeconds).toBe(0);

    const manualWithTimesWorkingDay = computeAttendanceMetrics(
      {
        status: 'Present',
        checkInTime: '09:30',
        checkOutTime: '18:00',
      },
      new Date(),
      { isHoliday: false }
    );
    expect(manualWithTimesWorkingDay.hasWorkingHours).toBe(true);
    expect(manualWithTimesWorkingDay.netWorkingSeconds).toBe(8.5 * 3600); // 8h 30m

    const manualWithTimesHoliday = computeAttendanceMetrics(
      {
        status: 'Present',
        checkInTime: '09:30',
        checkOutTime: '18:00',
      },
      new Date(),
      { isHoliday: true }
    );
    expect(manualWithTimesHoliday.hasWorkingHours).toBe(false);
    expect(manualWithTimesHoliday.netWorkingSeconds).toBe(0);
  });

  test('Historical demo record with multiple breaks (09:30-18:00, 30m + 15m breaks) computes 8h 30m gross, 45m break, 7h 45m net', () => {
    const metrics = computeAttendanceMetrics(
      {
        status: 'Present',
        checkInTime: '09:30',
        checkOutTime: '18:00',
        breaks: [
          {
            startTime: new Date('2026-12-18T13:00:00+05:30'),
            endTime: new Date('2026-12-18T13:30:00+05:30'),
            durationSeconds: 1800,
          },
          {
            startTime: new Date('2026-12-18T16:00:00+05:30'),
            endTime: new Date('2026-12-18T16:15:00+05:30'),
            durationSeconds: 900,
          },
        ],
      },
      new Date(),
      { isHoliday: false }
    );

    expect(metrics.hasWorkingHours).toBe(true);
    expect(metrics.totalDurationSeconds).toBe(510 * 60); // 8h 30m
    expect(metrics.totalBreakSeconds).toBe(45 * 60); // 45m
    expect(metrics.netWorkingSeconds).toBe(465 * 60); // 7h 45m
  });
});

describe('Priority 1: Employee Attendance History Pagination (GET /api/attendance/my)', () => {
  let pagedEmpToken;
  let pagedEmpId;

  beforeAll(async () => {
    const email = `paged.emp.${Date.now()}@test.local`;
    const mobile = '9811122233';
    const user = await User.create({
      name: 'Paged Employee',
      email,
      mobile,
      password: 'Password123!',
      role: 'employee',
      isActive: true,
    });
    const emp = await Employee.create({
      user: user._id,
      employeeId: `EMP-PAG-${Date.now().toString().slice(-4)}`,
      fullName: 'Paged Employee',
      email,
      mobile,
      department: engDeptId,
      designation: 'QA Engineer',
      joiningDate: new Date('2026-01-01T00:00:00.000Z'),
      employmentStatus: 'Active',
    });
    pagedEmpId = emp._id;

    // 5 weekday records in Jan 2026: 3 Present, 2 Absent
    const dates = [
      { date: new Date('2026-01-05T00:00:00.000Z'), status: 'Present' },
      { date: new Date('2026-01-06T00:00:00.000Z'), status: 'Present' },
      { date: new Date('2026-01-07T00:00:00.000Z'), status: 'Absent' },
      { date: new Date('2026-01-08T00:00:00.000Z'), status: 'Present' },
      { date: new Date('2026-01-09T00:00:00.000Z'), status: 'Absent' },
    ];
    await Attendance.insertMany(
      dates.map((d) => ({
        employee: pagedEmpId,
        date: d.date,
        status: d.status,
        markedBy: user._id,
      }))
    );

    const loginRes = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: email, password: 'Password123!' });
    pagedEmpToken = loginRes.body.data.token;
  });

  test('Page 1 and Page 2 return correct record slices, metadata, and full summary across all pages', async () => {
    const p1 = await request(app)
      .get('/api/attendance/my?page=1&limit=2')
      .set('Authorization', `Bearer ${pagedEmpToken}`);
    expect(p1.statusCode).toBe(200);
    expect(p1.body.data.records).toHaveLength(2);
    expect(p1.body.data.pagination).toEqual({ total: 5, page: 1, limit: 2, totalPages: 3 });
    expect(p1.body.data.summary.total).toBe(5);
    expect(p1.body.data.summary.present).toBe(3);
    expect(p1.body.data.summary.absent).toBe(2);

    const p2 = await request(app)
      .get('/api/attendance/my?page=2&limit=2')
      .set('Authorization', `Bearer ${pagedEmpToken}`);
    expect(p2.statusCode).toBe(200);
    expect(p2.body.data.records).toHaveLength(2);
    expect(p2.body.data.pagination).toEqual({ total: 5, page: 2, limit: 2, totalPages: 3 });
    expect(p2.body.data.summary.total).toBe(5);

    const p3 = await request(app)
      .get('/api/attendance/my?page=3&limit=2')
      .set('Authorization', `Bearer ${pagedEmpToken}`);
    expect(p3.statusCode).toBe(200);
    expect(p3.body.data.records).toHaveLength(1);
  });

  test('Empty filtered results return empty array and totalPages=1', async () => {
    const res = await request(app)
      .get('/api/attendance/my?status=Half%20Day&page=1&limit=15')
      .set('Authorization', `Bearer ${pagedEmpToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.records).toEqual([]);
    expect(res.body.data.pagination).toEqual({ total: 0, page: 1, limit: 15, totalPages: 1 });
    expect(res.body.data.summary.total).toBe(0);
  });

  test('Invalid pagination parameters return 400', async () => {
    const badPage = await request(app)
      .get('/api/attendance/my?page=0')
      .set('Authorization', `Bearer ${pagedEmpToken}`);
    expect(badPage.statusCode).toBe(400);

    const badText = await request(app)
      .get('/api/attendance/my?page=abc')
      .set('Authorization', `Bearer ${pagedEmpToken}`);
    expect(badText.statusCode).toBe(400);

    const badLimit = await request(app)
      .get('/api/attendance/my?limit=101')
      .set('Authorization', `Bearer ${pagedEmpToken}`);
    expect(badLimit.statusCode).toBe(400);
  });
});

describe('Priority 3: JWT Logout & Session Revocation', () => {
  const RevokedToken = require('../models/RevokedToken');
  const PasswordResetOtp = require('../models/PasswordResetOtp');
  let sessionUser;
  const userEmail = `logout.user.${Date.now()}@test.local`;
  const userMobile = '9822233344';

  beforeAll(async () => {
    await RevokedToken.deleteMany({});
    sessionUser = await User.create({
      name: 'Session Test User',
      email: userEmail,
      mobile: userMobile,
      password: 'OldPassword123!',
      role: 'employee',
      isActive: true,
    });
  });

  test('Logout revokes only the current JWT (per-session) and allows re-login', async () => {
    const loginA = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: userEmail, password: 'OldPassword123!' });
    const tokenA = loginA.body.data.token;

    const loginB = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: userEmail, password: 'OldPassword123!' });
    const tokenB = loginB.body.data.token;

    const beforeLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(beforeLogout.statusCode).toBe(200);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(logoutRes.statusCode).toBe(200);

    const afterLogoutA = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(afterLogoutA.statusCode).toBe(401);

    // Other device session stays valid on per-session logout
    const afterLogoutB = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(afterLogoutB.statusCode).toBe(200);

    // New login still works
    const loginC = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: userEmail, password: 'OldPassword123!' });
    expect(loginC.statusCode).toBe(200);
    expect(loginC.body.data.token).toBeTruthy();
  });

  test('Password change and OTP reset revoke existing tokens globally; deactivated user returns 403', async () => {
    const loginRes = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: userEmail, password: 'OldPassword123!' });
    const oldToken = loginRes.body.data.token;

    const cpRes = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${oldToken}`)
      .send({
        currentPassword: 'OldPassword123!',
        newPassword: 'NewPassword123!',
        confirmPassword: 'NewPassword123!',
      });
    expect(cpRes.statusCode).toBe(200);

    const meAfterChange = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(meAfterChange.statusCode).toBe(401);

    // Login with new password then test OTP reset revocation
    const login2 = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: userEmail, password: 'NewPassword123!' });
    const token2 = login2.body.data.token;

    const otpCode = '654321';
    const bcrypt = require('bcryptjs');
    await PasswordResetOtp.deleteMany({ user: sessionUser._id });
    await PasswordResetOtp.create({
      user: sessionUser._id,
      email: userEmail,
      role: 'employee',
      otpHash: await bcrypt.hash(otpCode, 10),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    const verifyRes = await request(app)
      .post('/api/auth/verify-reset-otp')
      .send({ email: userEmail, otp: otpCode });
    expect(verifyRes.statusCode).toBe(200);
    const { resetToken } = verifyRes.body.data;

    const resetRes = await request(app)
      .post('/api/auth/reset-password')
      .send({
        email: userEmail,
        resetToken,
        newPassword: 'ResetPassword123!',
        confirmPassword: 'ResetPassword123!',
      });
    expect(resetRes.statusCode).toBe(200);

    const meAfterReset = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token2}`);
    expect(meAfterReset.statusCode).toBe(401);

    // Deactivated account cannot authenticate
    const login3 = await request(app)
      .post('/api/auth/employee/login')
      .send({ identifier: userEmail, password: 'ResetPassword123!' });
    const token3 = login3.body.data.token;
    await User.updateOne({ _id: sessionUser._id }, { $set: { isActive: false } });

    const meDeactivated = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token3}`);
    expect(meDeactivated.statusCode).toBe(403);
  });
});

describe('Priority 4: Distributed Rate Limiting Store', () => {
  const express = require('express');
  const rateLimit = require('express-rate-limit');
  const RateLimitHit = require('../models/RateLimitHit');
  const { MongooseRateLimitStore, createRateLimitStore } = require('../utils/rateLimitStore');

  beforeAll(async () => {
    await RateLimitHit.deleteMany({});
  });

  test('createRateLimitStore isolates NODE_ENV=test and enforces production safety', () => {
    expect(createRateLimitStore({ env: { NODE_ENV: 'test' } })).toBeUndefined();
    expect(() =>
      createRateLimitStore({ env: { NODE_ENV: 'production', RATE_LIMIT_STORE: 'memory' } })
    ).toThrow(/not allowed in production/i);
    expect(() =>
      createRateLimitStore({ env: { NODE_ENV: 'production', RATE_LIMIT_STORE: 'redis' } })
    ).toThrow(/REDIS_URL/i);

    const devStore = createRateLimitStore({ env: { NODE_ENV: 'development' }, prefix: 'rl:test:' });
    expect(devStore).toBeInstanceOf(MongooseRateLimitStore);
  });

  test('MongooseRateLimitStore persists hits in MongoDB and triggers 429 + RateLimit-* headers', async () => {
    const store = new MongooseRateLimitStore({ prefix: 'rl:unit:' });
    const miniApp = express();
    miniApp.use(
      rateLimit({
        windowMs: 60 * 1000,
        max: 2,
        standardHeaders: true,
        legacyHeaders: false,
        store,
        message: { success: false, message: 'Rate limit exceeded' },
      })
    );
    miniApp.get('/ping', (_req, res) => res.status(200).json({ ok: true }));

    const r1 = await request(miniApp).get('/ping');
    expect(r1.statusCode).toBe(200);
    expect(r1.headers['ratelimit-limit']).toBe('2');
    expect(r1.headers['ratelimit-remaining']).toBe('1');

    const r2 = await request(miniApp).get('/ping');
    expect(r2.statusCode).toBe(200);
    expect(r2.headers['ratelimit-remaining']).toBe('0');

    const r3 = await request(miniApp).get('/ping');
    expect(r3.statusCode).toBe(429);
    expect(r3.body.message).toBe('Rate limit exceeded');

    const storedCount = await RateLimitHit.countDocuments({ key: { $regex: /^rl:unit:/ } });
    expect(storedCount).toBeGreaterThanOrEqual(1);
  });
});

describe('Priority 5: Payroll CSV Export Streaming', () => {
  const Payroll = require('../models/Payroll');
  const { exportPayrollCsv } = require('../controllers/payrollController');

  test('Streams multi-row CSV with UTF-8 BOM, headers, and formula-injection escaping', async () => {
    const emp = await Employee.findOne();
    const adminUser = await User.findOne({ role: 'admin' });
    if (emp && adminUser) {
      await Payroll.deleteMany({ employee: emp._id, year: 2028, month: 1 });
      await Payroll.create({
        employee: emp._id,
        department: emp.department || engDeptId,
        month: 1,
        year: 2028,
        basicSalary: 50000,
        hra: 10000,
        otherAllowances: 5000,
        bonus: 2000,
        grossSalary: 67000,
        deductions: 3000,
        netPayableSalary: 64000,
        status: 'Paid',
        paymentDate: new Date('2028-01-31T00:00:00.000Z'),
        paymentReference: '=CMD|calc',
        generatedBy: adminUser._id,
      });
    }

    const res = await request(app)
      .get('/api/payroll/reports/export?year=2028&month=1')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/i);
    expect(res.headers['content-disposition']).toContain('worksphere-payroll-2028-1.csv');
    expect(res.text.startsWith('\uFEFF')).toBe(true);
    expect(res.text).toContain('Period,Employee ID,Employee Name,Department,Designation');
    // Formula-injection value prefixed with single quote by csvCell
    expect(res.text).toContain("'=CMD|calc");
  });

  test('Empty CSV export returns BOM and header row cleanly', async () => {
    const res = await request(app)
      .get('/api/payroll/reports/export?year=1999&month=12')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.text.startsWith('\uFEFF')).toBe(true);
    const lines = res.text.replace(/^\uFEFF/, '').split('\r\n');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Net Payable Salary');
  });

  test('Handles cursor error mid-stream safely when headersSent is true', async () => {
    const findSpy = jest.spyOn(Payroll, 'find').mockReturnValue({
      populate: () => ({
        populate: () => ({
          sort: () => ({
            lean: () => ({
              cursor: () => ({
                async *[Symbol.asyncIterator]() {
                  throw new Error('Simulated cursor failure');
                },
                close: jest.fn().mockResolvedValue(undefined),
              }),
            }),
          }),
        }),
      }),
    });

    const EventEmitter = require('events');
    const mockReq = new EventEmitter();
    mockReq.query = {};
    const mockRes = {
      headersSent: false,
      destroyed: false,
      writableEnded: false,
      status: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
      write: jest.fn(() => {
        mockRes.headersSent = true;
        return true;
      }),
      once: jest.fn(),
      end: jest.fn(),
      destroy: jest.fn(),
    };
    const next = jest.fn();

    await exportPayrollCsv(mockReq, mockRes, next);

    expect(mockRes.destroy).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
    findSpy.mockRestore();
  });
});

describe('Demo Admin Management (Primary Admin Only)', () => {
  const demoEmail = `demo.eval.${Date.now()}@worksphere.com`;
  const demoPassword = 'DemoAdmin@2027!';
  let demoToken;
  let empCountBefore;

  beforeAll(async () => {
    await User.deleteMany({ isDemoAdmin: true });
    empCountBefore = await Employee.countDocuments();
  });

  test('Primary Admin checks status, prevents duplicate email, creates Demo Admin, and enforces RBAC', async () => {
    const initialStatus = await request(app)
      .get('/api/accounts/demo-admin')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(initialStatus.statusCode).toBe(200);
    expect(initialStatus.body.data.exists).toBe(false);

    // Duplicate email (existing admin) rejected with 409
    const dupEmailRes = await request(app)
      .post('/api/accounts/demo-admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Duplicate Email Admin',
        email: 'admin@test.local',
        password: demoPassword,
      });
    expect(dupEmailRes.statusCode).toBe(409);

    // Create Demo Admin
    const createRes = await request(app)
      .post('/api/accounts/demo-admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Frigga Demo Admin',
        email: demoEmail,
        password: demoPassword,
      });
    expect(createRes.statusCode).toBe(201);
    expect(createRes.body.data.exists).toBe(true);
    expect(createRes.body.data.demoAdmin.email).toBe(demoEmail);
    expect(createRes.body.data.demoAdmin.role).toBe('admin');
    expect(createRes.body.data.demoAdmin.isDemoAdmin).toBe(true);
    expect(createRes.body.data.demoAdmin.password).toBeUndefined();

    // Second Demo Admin rejected with 409
    const dupDemoRes = await request(app)
      .post('/api/accounts/demo-admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Another Demo',
        email: `another.${Date.now()}@worksphere.com`,
        password: demoPassword,
      });
    expect(dupDemoRes.statusCode).toBe(409);

    // Demo Admin logs in and accesses Admin Dashboard & Employees
    const loginRes = await request(app)
      .post('/api/auth/hr/login')
      .send({ identifier: demoEmail, password: demoPassword });
    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.body.data.user.role).toBe('admin');
    expect(loginRes.body.data.user.isDemoAdmin).toBe(true);
    demoToken = loginRes.body.data.token;

    const dashRes = await request(app)
      .get('/api/dashboard/admin')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(dashRes.statusCode).toBe(200);

    // Demo Admin CANNOT view, create, or delete Demo Admin accounts (403)
    const demoGet = await request(app)
      .get('/api/accounts/demo-admin')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(demoGet.statusCode).toBe(403);

    const demoCreate = await request(app)
      .post('/api/accounts/demo-admin')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ name: 'Demo Attempt', email: 'x@worksphere.com', password: demoPassword });
    expect(demoCreate.statusCode).toBe(403);

    const demoDelete = await request(app)
      .delete('/api/accounts/demo-admin')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(demoDelete.statusCode).toBe(403);
  });

  test('Primary Admin deletes Demo Admin; Demo Admin loses access while Main Admin & HR data stay intact', async () => {
    const delRes = await request(app)
      .delete('/api/accounts/demo-admin')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.statusCode).toBe(200);
    expect(delRes.body.data.exists).toBe(false);

    // Demo Admin existing JWT rejected immediately
    const postDeleteMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(postDeleteMe.statusCode).toBe(401);

    // Demo Admin login rejected
    const postDeleteLogin = await request(app)
      .post('/api/auth/hr/login')
      .send({ identifier: demoEmail, password: demoPassword });
    expect(postDeleteLogin.statusCode).toBe(401);

    // Original Admin cannot be deleted (404 because no Demo Admin exists) and still works
    const secondDel = await request(app)
      .delete('/api/accounts/demo-admin')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(secondDel.statusCode).toBe(404);

    const mainAdminMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mainAdminMe.statusCode).toBe(200);
    expect(mainAdminMe.body.data.user.email).toBe('admin@test.local');

    // Existing employees preserved
    const empCountAfter = await Employee.countDocuments();
    expect(empCountAfter).toBe(empCountBefore);
  });
});
