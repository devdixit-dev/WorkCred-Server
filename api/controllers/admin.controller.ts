import { Request, Response } from 'express';
import handleResponse from '../services/handleResponse.service';
import Company from '../models/company.model';
import User from '../models/user.model';
import Attendance from '../models/attendance.model';
import Leave from '../models/leave.model';
import Payroll from '../models/payroll.model';
import Activity from '../models/activity.model';
import { hashPassword } from '../services/bcrypt.service';

const getCurrentUser = (req: Request) => (req as any).user;
const isAdmin = (req: Request) => getCurrentUser(req)?.role === 'Admin';

const monthName = (date = new Date()) =>
  date.toLocaleString('en-IN', { month: 'long' });

const isoDate = (date = new Date()) => date.toISOString().split('T')[0];

const toEmployeeDto = (user: any) => ({
  id: String(user._id),
  employeeId: user.employeeId,
  firstName: user.name?.split(' ')[0] || '',
  lastName: user.name?.split(' ').slice(1).join(' ') || '',
  email: user.email || '',
  phone: user.phone ? String(user.phone) : '',
  department: user.department || '',
  designation: user.designation || '',
  joiningDate: user.joiningDate ? new Date(user.joiningDate).toISOString().split('T')[0] : '',
  status: user.isActive ? 'active' : 'inactive',
  salary: {
    basic: user.basicSalary || 0,
    hra: user.hra || 0,
    da: 0,
    allowances: user.allowance || 0,
    deductions: 0
  }
});

const upsertPayrollForUser = async (companyId: string, user: any, month: string, year: number) => {
  const basic = Number(user.basicSalary || 0);
  const hra = Number(user.hra || 0);
  const da = 0;
  const allowances = Number(user.allowance || 0);
  const gross = basic + hra + da + allowances;
  const pf = Math.round(basic * 0.12);
  const tax = Math.round(gross * 0.1);
  const otherDeductions = 0;
  const totalDeductions = pf + tax + otherDeductions;
  const net = gross - totalDeductions;

  await Payroll.findOneAndUpdate(
    { company: companyId as any, employee: user._id, month, year },
    {
      company: companyId as any,
      employee: user._id,
      month,
      year,
      basicSalary: basic,
      hra,
      da,
      allowances,
      grossSalary: gross,
      pf,
      tax,
      otherDeductions,
      totalDeductions,
      netSalary: net,
      status: 'processed',
      processedOn: isoDate()
    },
    { upsert: true, new: true }
  );
};

const createActivity = async (
  company: string,
  type: 'leave' | 'attendance' | 'payroll' | 'employee' | 'announcement',
  title: string,
  description: string,
  employee?: string
) => {
  await Activity.create({
    company: company as any,
    type,
    title,
    description,
    employee: employee ? (employee as any) : undefined
  });
};

export const completeOnboarding = async (req: Request, res: Response) => {
  try {
    if (!isAdmin(req)) return handleResponse(res, 403, 'Admin access required');

    const currentUser = getCurrentUser(req);
    const company = await Company.findById(currentUser.company);
    if (!company) return handleResponse(res, 404, 'Company not found');

    const { employees = [], workingHours, companyDetails } = req.body;

    if (workingHours) company.workingHours = workingHours;
    if (companyDetails) {
      if (companyDetails.logo) company.companyCert = companyDetails.logo;
      if (companyDetails.website) company.website = companyDetails.website;
    }

    const createdEmployeeIds: string[] = [];
    const currentMonth = monthName();
    const currentYear = new Date().getFullYear();

    for (const employee of employees) {
      const email = employee.email || `${employee.employeeId.toLowerCase()}@${company.companyEmail.split('@')[1]}`;
      const encrypted = await hashPassword(employee.password || 'password123', 10);
      if (!encrypted) continue;

      const existing = await User.findOne({ $or: [{ email }, { employeeId: employee.employeeId }] }).lean();
      if (existing) continue;

      const created = await User.create({
        name: `${employee.firstName} ${employee.lastName || ''}`.trim(),
        email,
        password: encrypted,
        role: 'User',
        employeeId: employee.employeeId,
        company: company._id,
        department: employee.department || undefined,
        designation: employee.designation || undefined,
        isActive: true,
        isVerified: true
      });

      createdEmployeeIds.push(String(created._id));
      await upsertPayrollForUser(String(company._id), created, currentMonth, currentYear);
      await createActivity(String(company._id), 'employee', 'New Employee Joined', `${created.name} was onboarded`, String(created._id));
    }

    if (createdEmployeeIds.length > 0) {
      await Company.findByIdAndUpdate(company._id, { $addToSet: { employees: { $each: createdEmployeeIds as any } } });
    }

    company.isOnboarded = true;
    await company.save();

    return handleResponse(res, 200, 'Onboarding completed', { created: createdEmployeeIds.length });
  } catch (error) {
    console.error(`Error in completeOnboarding: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const listEmployees = async (req: Request, res: Response) => {
  try {
    if (!isAdmin(req)) return handleResponse(res, 403, 'Admin access required');
    const currentUser = getCurrentUser(req);

    const users = await User.find({ company: currentUser.company, role: 'User' }).lean();
    return handleResponse(res, 200, 'Employees fetched', users.map(toEmployeeDto));
  } catch (error) {
    console.error(`Error in listEmployees: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const createEmployee = async (req: Request, res: Response) => {
  try {
    if (!isAdmin(req)) return handleResponse(res, 403, 'Admin access required');
    const currentUser = getCurrentUser(req);
    const company = await Company.findById(currentUser.company);
    if (!company) return handleResponse(res, 404, 'Company not found');

    const {
      employeeId,
      firstName,
      lastName = '',
      email = '',
      phone = '',
      department = '',
      designation = '',
      joiningDate,
      basicSalary,
      hra = 0,
      allowance = 0,
      password = 'password123'
    } = req.body;

    const employeeEmail = email || `${employeeId.toLowerCase()}@${company.companyEmail.split('@')[1]}`;
    const existing = await User.findOne({ $or: [{ email: employeeEmail }, { employeeId }] }).lean();
    if (existing) return handleResponse(res, 409, 'Employee already exists');

    const encrypted = await hashPassword(password, 10);
    if (!encrypted) return handleResponse(res, 500, 'Unable to secure password');

    const created = await User.create({
      name: `${firstName} ${lastName}`.trim(),
      email: employeeEmail,
      password: encrypted,
      role: 'User',
      employeeId,
      phone: phone ? Number(phone) : undefined,
      company: company._id,
      department: department || undefined,
      designation: designation || undefined,
      joiningDate: joiningDate || new Date(),
      isActive: true,
      isVerified: true,
      basicSalary,
      hra,
      allowance
    });

    await Company.findByIdAndUpdate(company._id, { $addToSet: { employees: created._id } });
    await upsertPayrollForUser(String(company._id), created, monthName(), new Date().getFullYear());
    await createActivity(String(company._id), 'employee', 'New Employee Added', `${created.name} has been added`, String(created._id));

    return handleResponse(res, 201, 'Employee created', toEmployeeDto(created));
  } catch (error) {
    console.error(`Error in createEmployee: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const getAttendanceByDate = async (req: Request, res: Response) => {
  try {
    if (!isAdmin(req)) return handleResponse(res, 403, 'Admin access required');
    const currentUser = getCurrentUser(req);
    const date = String(req.query.date || isoDate());

    const users = await User.find({ company: currentUser.company, role: 'User', isActive: true }).lean();
    const attendance = await Attendance.find({ company: currentUser.company, date }).lean();
    const attendanceMap = new Map(attendance.map((a: any) => [String(a.employee), a]));

    const data = users.map((u: any) => {
      const row: any = attendanceMap.get(String(u._id));
      return {
        ...toEmployeeDto(u),
        attendance: row
          ? { status: row.status, checkIn: row.checkIn || '', checkOut: row.checkOut || '' }
          : { status: 'present', checkIn: '09:00', checkOut: '18:00' }
      };
    });

    return handleResponse(res, 200, 'Attendance fetched', data);
  } catch (error) {
    console.error(`Error in getAttendanceByDate: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const saveAttendance = async (req: Request, res: Response) => {
  try {
    if (!isAdmin(req)) return handleResponse(res, 403, 'Admin access required');
    const currentUser = getCurrentUser(req);
    const { date, records } = req.body;

    for (const record of records) {
      await Attendance.findOneAndUpdate(
        { company: currentUser.company, employee: record.employeeId, date },
        {
          company: currentUser.company,
          employee: record.employeeId,
          date,
          status: record.status,
          checkIn: record.checkIn || '',
          checkOut: record.checkOut || ''
        },
        { upsert: true, new: true }
      );
    }

    await createActivity(currentUser.company, 'attendance', 'Attendance Saved', `Attendance was saved for ${date}`);
    return handleResponse(res, 200, 'Attendance saved');
  } catch (error) {
    console.error(`Error in saveAttendance: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const getLeaves = async (req: Request, res: Response) => {
  try {
    const currentUser = getCurrentUser(req);
    const admin = isAdmin(req);
    const filter: any = { company: currentUser.company };
    if (!admin) filter.employee = currentUser._id;

    const leaves = await Leave.find(filter).sort({ createdAt: -1 }).populate('employee', 'name employeeId department designation').lean();
    const data = leaves.map((item: any) => ({
      id: String(item._id),
      employeeId: String(item.employee?._id || item.employee),
      employeeName: item.employee?.name || '',
      employeeCode: item.employee?.employeeId || '',
      employeeDepartment: item.employee?.department || '',
      employeeDesignation: item.employee?.designation || '',
      leaveType: item.leaveType,
      startDate: item.startDate,
      endDate: item.endDate,
      days: item.days,
      reason: item.reason,
      status: item.status,
      comments: item.comments || '',
      approvedBy: item.approvedBy ? String(item.approvedBy) : '',
      appliedOn: item.createdAt ? new Date(item.createdAt).toISOString().split('T')[0] : isoDate()
    }));

    return handleResponse(res, 200, 'Leaves fetched', data);
  } catch (error) {
    console.error(`Error in getLeaves: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const applyLeave = async (req: Request, res: Response) => {
  try {
    const currentUser = getCurrentUser(req);
    const { leaveType, startDate, endDate, reason } = req.body;
    const days = Math.max(1, Math.floor((new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24)) + 1);

    const created = await Leave.create({
      company: currentUser.company,
      employee: currentUser._id,
      leaveType,
      startDate,
      endDate,
      days,
      reason
    });

    await createActivity(currentUser.company, 'leave', 'Leave Request', `New ${leaveType} leave request submitted`, String(currentUser._id));
    return handleResponse(res, 201, 'Leave applied', { id: String(created._id) });
  } catch (error) {
    console.error(`Error in applyLeave: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const takeLeaveAction = async (req: Request, res: Response) => {
  try {
    if (!isAdmin(req)) return handleResponse(res, 403, 'Admin access required');
    const currentUser = getCurrentUser(req);
    const { id } = req.params;
    const { status, comments = '' } = req.body;

    const updated = await Leave.findOneAndUpdate(
      { _id: id, company: currentUser.company },
      { status, comments, approvedBy: currentUser._id },
      { new: true }
    );

    if (!updated) return handleResponse(res, 404, 'Leave not found');
    await createActivity(currentUser.company, 'leave', `Leave ${status}`, `A leave request was ${status}`, String(updated.employee));
    return handleResponse(res, 200, `Leave ${status}`);
  } catch (error) {
    console.error(`Error in takeLeaveAction: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const getPayroll = async (req: Request, res: Response) => {
  try {
    const currentUser = getCurrentUser(req);
    const month = String(req.query.month || monthName());
    const year = Number(req.query.year || new Date().getFullYear());
    const admin = isAdmin(req);

    if (admin) {
      const employees = await User.find({ company: currentUser.company, role: 'User', isActive: true }).lean();
      for (const employee of employees) {
        await upsertPayrollForUser(String(currentUser.company), employee, month, year);
      }
    } else {
      const employee = await User.findById(currentUser._id).lean();
      if (employee) {
        await upsertPayrollForUser(String(currentUser.company), employee, month, year);
      }
    }

    const payrollFilter: any = { company: currentUser.company, month, year };
    if (!admin) payrollFilter.employee = currentUser._id;

    const payrolls = await Payroll.find(payrollFilter).sort({ createdAt: -1 }).populate('employee', 'name employeeId department designation email').lean();
    const data = payrolls.map((p: any) => ({
      id: String(p._id),
      employeeId: String(p.employee?._id || p.employee),
      employeeName: p.employee?.name || '',
      employeeCode: p.employee?.employeeId || '',
      employeeDepartment: p.employee?.department || '',
      employeeDesignation: p.employee?.designation || '',
      month: p.month,
      year: p.year,
      basicSalary: p.basicSalary,
      hra: p.hra,
      da: p.da,
      allowances: p.allowances,
      grossSalary: p.grossSalary,
      pf: p.pf,
      tax: p.tax,
      otherDeductions: p.otherDeductions,
      totalDeductions: p.totalDeductions,
      netSalary: p.netSalary,
      status: p.status,
      processedOn: p.processedOn || ''
    }));

    return handleResponse(res, 200, 'Payroll fetched', data);
  } catch (error) {
    console.error(`Error in getPayroll: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const runPayroll = async (req: Request, res: Response) => {
  try {
    if (!isAdmin(req)) return handleResponse(res, 403, 'Admin access required');
    const currentUser = getCurrentUser(req);
    const month = String(req.body.month || monthName());
    const year = Number(req.body.year || new Date().getFullYear());
    const employees = await User.find({ company: currentUser.company, role: 'User', isActive: true }).lean();

    for (const employee of employees) {
      await upsertPayrollForUser(String(currentUser.company), employee, month, year);
    }

    await createActivity(currentUser.company, 'payroll', 'Payroll Processed', `${month} ${year} payroll processed for ${employees.length} employees`);
    return handleResponse(res, 200, 'Payroll processed');
  } catch (error) {
    console.error(`Error in runPayroll: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const getLeaveBalances = async (req: Request, res: Response) => {
  try {
    const currentUser = getCurrentUser(req);
    const admin = isAdmin(req);
    const users = await User.find(admin ? { company: currentUser.company, role: 'User', isActive: true } : { _id: currentUser._id }).lean();

    const data = await Promise.all(
      users.map(async (u: any) => {
        const approvedLeaves = await Leave.find({ company: currentUser.company, employee: u._id, status: 'approved' }).lean();
        const used = {
          casual: 0,
          sick: 0,
          earned: 0
        };

        approvedLeaves.forEach((l: any) => {
          if (l.leaveType in used) used[l.leaveType as keyof typeof used] += Number(l.days || 0);
        });

        return {
          employee: toEmployeeDto(u),
          balance: {
            casual: { total: 12, used: used.casual, balance: Math.max(0, 12 - used.casual) },
            sick: { total: 10, used: used.sick, balance: Math.max(0, 10 - used.sick) },
            earned: { total: 15, used: used.earned, balance: Math.max(0, 15 - used.earned) }
          }
        };
      })
    );

    return handleResponse(res, 200, 'Leave balances fetched', data);
  } catch (error) {
    console.error(`Error in getLeaveBalances: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const getDashboardData = async (req: Request, res: Response) => {
  try {
    const currentUser = getCurrentUser(req);
    const admin = isAdmin(req);
    const today = isoDate();
    const month = monthName();
    const year = new Date().getFullYear();

    if (!admin) {
      const myAttendance = await Attendance.find({ company: currentUser.company, employee: currentUser._id }).sort({ date: -1 }).limit(31).lean();
      const myLeaves = await Leave.find({ company: currentUser.company, employee: currentUser._id }).sort({ createdAt: -1 }).limit(10).lean();
      const myPayroll = await Payroll.findOne({ company: currentUser.company, employee: currentUser._id, month, year }).lean();

      return handleResponse(res, 200, 'Dashboard fetched', {
        role: 'User',
        attendance: myAttendance,
        leaves: myLeaves,
        payroll: myPayroll
      });
    }

    const totalEmployees = await User.countDocuments({ company: currentUser.company, role: 'User', isActive: true });
    const presentToday = await Attendance.countDocuments({ company: currentUser.company, date: today, status: 'present' });
    const pendingLeaves = await Leave.countDocuments({ company: currentUser.company, status: 'pending' });
    const payrolls = await Payroll.find({ company: currentUser.company, month, year }).lean();
    const monthlyPayroll = payrolls.reduce((sum: number, p: any) => sum + Number(p.grossSalary || 0), 0);
    const departments = await User.aggregate([
      { $match: { company: currentUser.company, role: 'User', isActive: true } },
      { $group: { _id: '$department', count: { $sum: 1 } } }
    ]);
    const recentActivities = await Activity.find({ company: currentUser.company }).sort({ createdAt: -1 }).limit(10).lean();
    const weeklyAttendance = await Attendance.aggregate([
      { $match: { company: currentUser.company } },
      {
        $group: {
          _id: '$date',
          present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } }
        }
      },
      { $sort: { _id: -1 } },
      { $limit: 7 }
    ]);

    return handleResponse(res, 200, 'Dashboard fetched', {
      role: 'Admin',
      totalEmployees,
      presentToday,
      pendingLeaves,
      monthlyPayroll,
      departments: departments.map((d: any) => ({ name: d._id || 'General', value: d.count })),
      recentActivities: recentActivities.map((a: any) => ({
        id: String(a._id),
        type: a.type,
        title: a.title,
        description: a.description,
        timestamp: a.createdAt
      })),
      weeklyAttendance: weeklyAttendance
        .map((w: any) => ({ day: w._id, present: w.present, absent: w.absent }))
        .reverse()
    });
  } catch (error) {
    console.error(`Error in getDashboardData: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const getMyAttendance = async (req: Request, res: Response) => {
  try {
    const currentUser = getCurrentUser(req);
    const records = await Attendance.find({ company: currentUser.company, employee: currentUser._id })
      .sort({ date: -1 })
      .lean();

    const data = records.map((r: any) => ({
      id: String(r._id),
      employeeId: String(currentUser._id),
      date: r.date,
      status: r.status,
      checkIn: r.checkIn || '',
      checkOut: r.checkOut || '',
      workingHours: Number(r.workingHours || 0)
    }));

    return handleResponse(res, 200, 'Attendance fetched', data);
  } catch (error) {
    console.error(`Error in getMyAttendance: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};

export const getReportsSummary = async (req: Request, res: Response) => {
  try {
    if (!isAdmin(req)) return handleResponse(res, 403, 'Admin access required');
    const currentUser = getCurrentUser(req);
    const currentYear = new Date().getFullYear();

    const employees = await User.find({ company: currentUser.company, role: 'User', isActive: true }).lean();
    const payrolls = await Payroll.find({ company: currentUser.company, year: currentYear }).lean();
    const attendance = await Attendance.find({ company: currentUser.company }).lean();

    const deptMap = new Map<string, number>();
    employees.forEach((emp: any) => {
      const key = emp.department || 'General';
      deptMap.set(key, (deptMap.get(key) || 0) + 1);
    });

    const attendanceByMonth: Record<string, { present: number; total: number }> = {};
    attendance.forEach((item: any) => {
      const month = item.date?.slice(5, 7);
      if (!month) return;
      if (!attendanceByMonth[month]) attendanceByMonth[month] = { present: 0, total: 0 };
      attendanceByMonth[month].total += 1;
      if (item.status === 'present') attendanceByMonth[month].present += 1;
    });

    const attendanceTrend = Object.entries(attendanceByMonth).map(([m, val]) => ({
      month: m,
      present: val.total ? Math.round((val.present / val.total) * 100) : 0,
      absent: val.total ? 100 - Math.round((val.present / val.total) * 100) : 0
    }));

    const payrollByMonth: Record<string, number> = {};
    payrolls.forEach((p: any) => {
      payrollByMonth[p.month] = (payrollByMonth[p.month] || 0) + Number(p.netSalary || 0);
    });

    const payrollTrend = Object.entries(payrollByMonth).map(([m, amount]) => ({
      month: m.slice(0, 3),
      amount: Number((amount / 100000).toFixed(2))
    }));

    return handleResponse(res, 200, 'Reports fetched', {
      totalWorkforce: employees.length,
      monthlyPayroll: payrolls.reduce((sum: number, p: any) => sum + Number(p.netSalary || 0), 0),
      departments: Array.from(deptMap.entries()).map(([name, employees]) => ({ name, employees })),
      attendanceTrend,
      payrollTrend
    });
  } catch (error) {
    console.error(`Error in getReportsSummary: ${error}`);
    return handleResponse(res, 500, 'Internal server error');
  }
};
