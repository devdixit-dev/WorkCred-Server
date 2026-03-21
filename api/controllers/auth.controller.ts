import { Request, Response } from 'express';
import handleResponse from '../services/handleResponse.service';
import Company from '../models/company.model';
import { hashPassword } from '../services/bcrypt.service';
import User from '../models/user.model';
import redisConnection from '../config/redis.config';
import { encodeJwt, verifyJwt } from '../utils/jwt.util';
import emailQueue from '../queues/email.queue';
import bcrypt from 'bcryptjs';

const getCookieOptions = (ageInMs: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: ageInMs
});

const formatAuthData = (user: any, company: any) => ({
  user: {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    employeeId: user.employeeId,
    department: user.department || '',
    designation: user.designation || ''
  },
  company: company
    ? {
        id: String(company._id),
        name: company.companyName,
        email: company.companyEmail,
        logo: company.companyCert || '',
        website: company.website || '',
        workingHours: company.workingHours || { start: '09:00', end: '18:00' },
        isOnboarded: Boolean(company.isOnboarded)
      }
    : null
});

export const authInit = async (req: Request, res: Response) => {
  try {
    const {
      companyName, companyType, companyGSTnumber, companyAdmin,
      companyContact, companyEmail, companyPassword
    } = req.body;

    const find = await Company.findOne({
      companyName, companyEmail, companyGSTnumber, isActive: true
    }).lean();

    if (find) return handleResponse(res, 400, "Company already exist");

    const hash = await hashPassword(companyPassword, 10);

    const company = await Company.create({
      companyName, companyType, companyGSTnumber, companyEmail,
      companyAdmin, companyContact
    });

    const createEmpID = 'EMP-001';

    const adminUser = await User.create({
      name: companyAdmin, email: companyEmail, password: String(hash),
      role: 'Admin', employeeId: createEmpID, phone: companyContact,
      company: company._id, isActive: false
    });

    await Company.findByIdAndUpdate(company._id, {
      $addToSet: { employees: adminUser._id }
    });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await redisConnection.set(`verification:${company._id}`, otp, "EX", 120);

    await emailQueue.add(
      'email:verification',
      { 
        to: companyEmail, 
        subject: 'Verification Mail - WorkCred Inc.', 
        text: `Welcome ${companyAdmin} to WorkCred Incorporation\nYour verification otp is ${otp}. Verify your account to login in your account. This otp is expired after 2 min`
      }
    );

    const payload = { id: company._id };
    const token = encodeJwt(payload);

    res.cookie('v_token', token, getCookieOptions(10 * 60 * 1000));

    return handleResponse(res, 200, "Account created", { email: companyEmail });
  }
  catch (error) {
    console.error(`Error in auth init: ${error}`);
    return handleResponse(res, 500, "Internal server error");
  }
};

export const verify = async (req: Request, res: Response) => {
  try {
    const { otp } = req.body;
    if (!otp) return handleResponse(res, 400, "OTP is required");

    const token = req.cookies.v_token;
    if (!token) return handleResponse(res, 401, "Unauthrised access denied");

    const decoded = verifyJwt(token);
    if (!decoded) return handleResponse(res, 403, "Invalid token");

    const storedOTP = await redisConnection.get(`verification:${decoded?.id}`);
    if (!storedOTP || otp !== storedOTP) return handleResponse(res, 400, "OTP is invalid or expired");

    let filter = {
      isActive: true,
      isVerified: true
    }

    const company = await Company.findByIdAndUpdate(
      decoded?.id,
      filter,
      { new: true }
    );

    if (!company) return handleResponse(res, 404, "Company not found");

    await User.findOneAndUpdate(
      { name: company.companyAdmin },
      filter,
      { new: true }
    );

    res.clearCookie('v_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax'
    });

    return handleResponse(res, 200, "Company and Admin both verified");
  }
  catch (error) {
    console.error(`Error in verify: ${error}`);
    return handleResponse(res, 500, "Internal server error");
  }
};

export const resendEmailVerification = async (req: Request, res: Response) => {
  try{
    const token = req.cookies.v_token;
    if (!token) return handleResponse(res, 401, "Unauthrised access denied");

    const decoded = verifyJwt(token);
    if (!decoded) return handleResponse(res, 403, "Invalid token");

    const company = await Company.findById(decoded.id);
    if(!company) return handleResponse(res, 404, "User not found");

    if(company.isActive && company.isVerified) {
      return handleResponse(res, 200, "Your account is already verified");
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await redisConnection.set(`verification:${company._id}`, otp, "EX", 120);

    await emailQueue.add(
      'email:verification',
      { 
        to: company.companyEmail, 
        subject: 'Verification Mail - WorkCred Inc.', 
        text: `Your verification otp is ${otp}. Verify your account to login in your account. This otp is expired after 2 min`
      }
    );

    return handleResponse(res, 200, "Verification code sent successfully");
  }
  catch(error) {
    console.error(`Error in resending verification email: ${error}`);
    return handleResponse(res, 500, "Internal server error");
  }
}

export const isTokenAvailable = async (req: Request, res: Response) => {
  try{
    const token = req.cookies.a_token;
    if(token) {
      return handleResponse(res, 200, 'Token available');
    } else {
      return handleResponse(res, 404, 'Token not provided');
    }
  }
  catch(error) {
    console.error(`Error in verifying token availability ${error}`);
    return handleResponse(res, 500, "Internal server error");
  }
}

export const signIn = async (req: Request, res: Response) => {
  try {
    const { email, password, role } = req.body;

    const user = await User.findOne({ email }).select("+password");
    if(!user) {
      return handleResponse(res, 404, 'User account not exist');
    }

    const comparePassword = await bcrypt.compare(password, user.password);
    if(!comparePassword) {
      return handleResponse(res, 403, 'User email or password is incorrect')
    }

    if(user.role !== role) {
      return handleResponse(res, 403, 'Unauthorised access denied');
    }

    if (!user.isActive || !user.isVerified) {
      return handleResponse(res, 403, 'Your account is not verified');
    }

    const payload = {
      id: user._id,
      email: user.email,
      company: user.company,
      role: user.role,
      verified: user.isVerified
    }

    const token = encodeJwt(payload);

    const company = await Company.findById(user.company).lean();
    const data = formatAuthData(user, company);

    res.cookie('a_token', token, getCookieOptions(30 * 60 * 1000));

    return handleResponse(res, 200, 'Logged in successfully', data);
  }
  catch (error) {
    console.error(`Error in sign in: ${error}`);
    return handleResponse(res, 500, "Internal server error");
  }
};

export const me = async (req: Request, res: Response) => {
  try {
    const token = req.cookies.a_token;
    if (!token) return handleResponse(res, 401, 'Unauthorized');

    const decoded = verifyJwt(token);
    if (!decoded || typeof decoded === 'string') {
      return handleResponse(res, 401, 'Invalid session');
    }

    const user = await User.findById(decoded.id).lean();
    if (!user || !user.isActive || !user.isVerified) {
      return handleResponse(res, 401, 'Unauthorized');
    }

    const company = await Company.findById(user.company).lean();
    return handleResponse(res, 200, 'Authenticated', formatAuthData(user, company));
  }
  catch (error) {
    console.error(`Error in me: ${error}`);
    return handleResponse(res, 500, "Internal server error");
  }
};

export const logout = async (_: Request, res: Response) => {
  try {
    res.clearCookie('a_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax'
    });

    return handleResponse(res, 200, 'Logged out successfully');
  }
  catch (error) {
    console.error(`Error in logout: ${error}`);
    return handleResponse(res, 500, "Internal server error");
  }
};

export const forgotPassword = (_req: Request, res: Response) => {
  try {
    return handleResponse(res, 501, "Forgot password flow is not implemented yet");
  }
  catch (error) {
    console.error(`Error in forgot password: ${error}`);
    return handleResponse(res, 500, "Internal server error");
  }
};

export const resetPassword = (_req: Request, res: Response) => {
  try {
    return handleResponse(res, 501, "Reset password flow is not implemented yet");
  }
  catch (error) {
    console.error(`Error in reset password: ${error}`);
    return handleResponse(res, 500, "Internal server error");
  }
};
