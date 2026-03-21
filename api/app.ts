import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import handleResponse from './services/handleResponse.service';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';

import authRouter from './routes/auth.route';
import userRouter from './routes/user.route';
import adminRouter from './routes/admin.route';
import loggerQueue from './queues/logger.queue';
import customRateLimiter from './services/rateLimiter.service';

const createServer = async () => {
  const app = express();
  const clientUrl = process.env.CLIENT_URL || "http://localhost:5471";
  const shouldLogRequests = process.env.LOG_REQUESTS === 'true';
  const parsedOrigins = clientUrl.split(',').map((origin) => origin.trim());

  app.use(helmet());
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.set('trust proxy', 1);

  app.use(cors({
    origin: parsedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
    optionsSuccessStatus: 200
  }));

  if (shouldLogRequests) {
    app.use((req: Request, _: Response, next: NextFunction) => {
      const entry = `${Date.now()} - ${req.url} | ${req.method} | ${req.ip} | ${req.headers["user-agent"]}\n`;
      // Non-blocking log enqueue keeps request latency low.
      loggerQueue.add(`log:${req.ip}`, { filename: "trace.log", entry }).catch((error) => {
        console.error(`Failed to enqueue request log: ${error}`);
      });
      next();
    });
  }

  app.use('/api/auth', authRouter);
  app.use('/api/user', userRouter);
  app.use('/api/admin', adminRouter);

  app.get('/', customRateLimiter(10 * 60 * 1000, 100), (_, res) => {
    return res.json({
      success: true,
      message: "healthy",
      uptime: process.uptime(),
      worker: process.pid
    });
  });

  app.use((err: any, _: Request, res: Response, _next: NextFunction) => {
    console.error(`Unhandled error: ${err}`);
    handleResponse(res, 500, "Internal server error");
  });

  app.use((_: Request, res: Response) => {
    handleResponse(res, 404, "Service not found");
  });

  return app;
}

export default createServer;
