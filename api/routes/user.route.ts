import { Router } from 'express';
import isAuthenticated from '../middlewares/isAuth.middleware';
import { validate } from '../middlewares/validation.middleware';
import { applyLeaveSchema } from '../validators/auth.validator';
import {
  applyLeave,
  getDashboardData,
  getLeaveBalances,
  getLeaves,
  getMyAttendance,
  getPayroll
} from '../controllers/admin.controller';

const userRouter = Router();

userRouter.use(isAuthenticated);

userRouter.get('/dashboard', getDashboardData);
userRouter.get('/attendance', getMyAttendance);

userRouter.get('/leaves', getLeaves);
userRouter.post('/leaves', validate(applyLeaveSchema), applyLeave);
userRouter.get('/leave-balance', getLeaveBalances);

userRouter.get('/payroll', getPayroll);

export default userRouter;
