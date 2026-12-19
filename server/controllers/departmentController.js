const Department = require('../models/Department');
const Employee = require('../models/Employee');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

// @desc    Get all departments with assigned employee counts
// @route   GET /api/departments
// @access  Private
const getDepartments = asyncHandler(async (_req, res) => {
  const departments = await Department.aggregate([
    {
      $lookup: {
        from: 'employees',
        localField: '_id',
        foreignField: 'department',
        as: 'employees',
      },
    },
    {
      $addFields: {
        employeeCount: { $size: '$employees' },
      },
    },
    {
      $project: {
        employees: 0,
        __v: 0,
      },
    },
    { $sort: { name: 1 } },
  ]);

  return sendSuccess(res, 200, 'Departments retrieved successfully.', departments);
});

// @desc    Get single department with employee count
// @route   GET /api/departments/:id
// @access  Private/Admin
const getDepartmentById = asyncHandler(async (req, res) => {
  const department = await Department.findById(req.params.id);
  if (!department) {
    throw new ApiError(404, 'Department not found.');
  }

  const employeeCount = await Employee.countDocuments({ department: department._id });

  return sendSuccess(res, 200, 'Department retrieved successfully.', {
    ...department.toJSON(),
    employeeCount,
  });
});

// @desc    Create department
// @route   POST /api/departments
// @access  Private/Admin
const createDepartment = asyncHandler(async (req, res) => {
  const { name, code, description } = req.body;

  const existing = await Department.findOne({
    name: { $regex: new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
  });
  if (existing) {
    throw new ApiError(409, `Department "${name.trim()}" already exists.`);
  }

  const department = await Department.create({
    name: name.trim(),
    code: code ? code.trim().toUpperCase() : '',
    description: description ? description.trim() : '',
  });

  return sendSuccess(res, 201, 'Department created successfully.', {
    ...department.toJSON(),
    employeeCount: 0,
  });
});

// @desc    Update department
// @route   PUT /api/departments/:id
// @access  Private/Admin
const updateDepartment = asyncHandler(async (req, res) => {
  const department = await Department.findById(req.params.id);
  if (!department) {
    throw new ApiError(404, 'Department not found.');
  }

  const { name, code, description } = req.body;

  if (name !== undefined) {
    const trimmed = name.trim();
    const conflict = await Department.findOne({
      _id: { $ne: department._id },
      name: { $regex: new RegExp(`^${trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    });
    if (conflict) {
      throw new ApiError(409, `Department "${trimmed}" already exists.`);
    }
    department.name = trimmed;
  }

  if (code !== undefined) department.code = code.trim().toUpperCase();
  if (description !== undefined) department.description = description.trim();

  await department.save();

  const employeeCount = await Employee.countDocuments({ department: department._id });

  return sendSuccess(res, 200, 'Department updated successfully.', {
    ...department.toJSON(),
    employeeCount,
  });
});

// @desc    Delete department (blocks if employees assigned unless reassignTo is supplied)
// @route   DELETE /api/departments/:id
// @access  Private/Admin
const deleteDepartment = asyncHandler(async (req, res) => {
  const department = await Department.findById(req.params.id);
  if (!department) {
    throw new ApiError(404, 'Department not found.');
  }

  const reassignTo = (req.query.reassignTo || (req.body && req.body.reassignTo) || '').trim();
  const assignedCount = await Employee.countDocuments({ department: department._id });

  if (assignedCount > 0) {
    if (!reassignTo) {
      throw new ApiError(
        409,
        `Cannot delete "${department.name}" because ${assignedCount} employee(s) are assigned to it. Please reassign them to another department first.`
      );
    }

    if (!/^[a-fA-F0-9]{24}$/.test(reassignTo)) {
      throw new ApiError(400, 'Invalid target department ID for reassignment.');
    }

    if (reassignTo === department._id.toString()) {
      throw new ApiError(400, 'Cannot reassign employees to the same department being deleted.');
    }

    const targetDepartment = await Department.findById(reassignTo);
    if (!targetDepartment) {
      throw new ApiError(404, 'Target department for reassignment not found.');
    }

    await Employee.updateMany(
      { department: department._id },
      { $set: { department: targetDepartment._id } }
    );
  }

  await Department.findByIdAndDelete(department._id);

  return sendSuccess(res, 200, 'Department deleted successfully.', {
    id: department._id,
    reassignedCount: assignedCount,
  });
});

// @desc    Get employees assigned to a specific department
// @route   GET /api/departments/:id/employees
// @access  Private/Admin
const getDepartmentEmployees = asyncHandler(async (req, res) => {
  const department = await Department.findById(req.params.id);
  if (!department) {
    throw new ApiError(404, 'Department not found.');
  }

  const employees = await Employee.find({ department: department._id })
    .select('employeeId fullName email designation employmentStatus avatarUrl phone')
    .sort({ fullName: 1 });

  return sendSuccess(res, 200, 'Department employees retrieved.', {
    department,
    employees,
  });
});

module.exports = {
  getDepartments,
  getDepartmentById,
  getDepartmentEmployees,
  createDepartment,
  updateDepartment,
  deleteDepartment,
};
