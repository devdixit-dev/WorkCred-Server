import { Router } from 'express';
import isAuthenticated from '../middlewares/isAuth.middleware';
import { validate } from '../middlewares/validation.middleware';
import {
  applyLeaveSchema,
  createEmployeeSchema,
  leaveActionSchema,
  onboardingSchema,
  saveAttendanceSchema
} from '../validators/auth.validator';
import {
  completeOnboarding,
  createEmployee,
  getAttendanceByDate,
  getDashboardData,
  getLeaveBalances,
  getLeaves,
  getPayroll,
  getReportsSummary,
  listEmployees,
  runPayroll,
  saveAttendance,
  takeLeaveAction
} from '../controllers/admin.controller';

const adminRouter = Router();

adminRouter.use(isAuthenticated);

adminRouter.get('/employees', listEmployees);

adminRouter.post('/employees', validate(createEmployeeSchema), createEmployee);

adminRouter.post('/onboarding', validate(onboardingSchema), completeOnboarding);

adminRouter.get('/dashboard', getDashboardData);

adminRouter.get('/attendance', getAttendanceByDate);
adminRouter.post('/attendance', validate(saveAttendanceSchema), saveAttendance);

adminRouter.get('/leaves', getLeaves);
adminRouter.patch('/leaves/:id', validate(leaveActionSchema), takeLeaveAction);
adminRouter.get('/leave-balances', getLeaveBalances);

adminRouter.get('/payroll', getPayroll);
adminRouter.post('/payroll/run', runPayroll);

adminRouter.get('/reports/summary', getReportsSummary);

export default adminRouter;
