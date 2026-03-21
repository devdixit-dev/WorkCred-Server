import Joi from "joi";

export const companyRegisterSchema = Joi.object({
  companyName: Joi.string().min(4).max(40).trim().required().messages({
    "string:empty": "Company name is required",
    "string:min": "Company name is at least 4 characters long",
    "string:max": "Company name should not exceed limit of 40 characters"
  }),
  companyGSTnumber: Joi.string().min(10).max(16).trim().required().messages({
    "string:empty": "Company GST number is required",
    "string:min": "Company GST number is at least 10 characters long",
    "string:max": "Company GST number should not exceed limit of 16 characters"
  }),
  companyAdmin: Joi.string().min(4).max(16).trim().required().messages({
    "string:empty": "Company admin is required",
    "string:min": "Company admin is at least 10 characters long",
    "string:max": "Company admin should not exceed limit of 16 characters"
  }),
  companyPassword: Joi.string().min(8).max(24).trim().required().messages({
    "string:empty": "Company password is required",
    "string:min": "Company password is at least 8 characters long",
    "string:max": "Company password should not exceed limit of 24 characters"
  }),
  companyType: Joi.string().min(3).max(20).required().messages({
    "string:empty": "Company type is required",
    "string:min": "Company type is at least 3 characters long",
    "string:max": "Company type should not exceed limit of 20 characters"
  }),
  companyEmail: Joi.string().min(8).max(30).trim().required().messages({
    "string:empty": "Company email is required",
    "string:min": "Company email is at least 8 characters long",
    "string:max": "Company email should not exceed limit of 30 characters"
  }),
  companyContact: Joi.string().min(10).required().messages({
    "string:empty": "Company contact is required",
    "string:min": "Company contact is at least 10 numbers long"
  })
});

export const signInSchema = Joi.object({
  email: Joi.string().email().trim().required(),
  password: Joi.string().min(8).max(24).trim().required(),
  role: Joi.string().valid("Admin", "User").required()
});

export const verifyOtpSchema = Joi.object({
  otp: Joi.string().length(6).pattern(/^\d+$/).required()
});

export const employeeSchema = Joi.object({
  employeeId: Joi.string().min(3).max(24).trim().required(),
  firstName: Joi.string().min(1).max(40).trim().required(),
  lastName: Joi.string().max(40).trim().allow("").default(""),
  email: Joi.string().email().trim().allow("").default(""),
  password: Joi.string().min(8).max(24).trim().allow("").default("password123"),
  department: Joi.string().max(40).trim().allow("").default(""),
  designation: Joi.string().max(60).trim().allow("").default("")
});

export const onboardingSchema = Joi.object({
  employees: Joi.array().items(employeeSchema).default([]),
  workingHours: Joi.object({
    start: Joi.string().pattern(/^\d{2}:\d{2}$/).required(),
    end: Joi.string().pattern(/^\d{2}:\d{2}$/).required()
  }).optional(),
  companyDetails: Joi.object({
    logo: Joi.string().allow("").default(""),
    website: Joi.string().uri().allow("").default("")
  }).optional()
});

export const createEmployeeSchema = Joi.object({
  employeeId: Joi.string().min(3).max(24).trim().required(),
  firstName: Joi.string().min(1).max(40).trim().required(),
  lastName: Joi.string().max(40).trim().allow("").default(""),
  email: Joi.string().email().trim().allow("").default(""),
  phone: Joi.string().pattern(/^\d{10}$/).allow("").optional(),
  department: Joi.string().max(40).trim().allow("").default(""),
  designation: Joi.string().max(60).trim().allow("").default(""),
  joiningDate: Joi.date().optional(),
  basicSalary: Joi.number().min(0).required(),
  hra: Joi.number().min(0).optional().default(0),
  allowance: Joi.number().min(0).optional().default(0),
  password: Joi.string().min(8).max(24).trim().allow("").default("password123")
});

export const saveAttendanceSchema = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  records: Joi.array().items(
    Joi.object({
      employeeId: Joi.string().required(),
      status: Joi.string().valid('present', 'absent', 'half-day', 'leave', 'weekend').required(),
      checkIn: Joi.string().allow('').optional(),
      checkOut: Joi.string().allow('').optional()
    })
  ).required()
});

export const applyLeaveSchema = Joi.object({
  leaveType: Joi.string().valid('casual', 'sick', 'earned', 'maternity', 'paternity', 'unpaid').required(),
  startDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  endDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  reason: Joi.string().min(3).max(400).required()
});

export const leaveActionSchema = Joi.object({
  status: Joi.string().valid('approved', 'rejected').required(),
  comments: Joi.string().allow('').optional()
});
