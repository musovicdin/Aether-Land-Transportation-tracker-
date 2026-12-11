import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';

import { env, isProduction, isTest } from './env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { assistantRouter } from './routes/assistant.js';
import { authRouter } from './routes/auth.js';
import { companyRouter } from './routes/company.js';
import { dashboardRouter } from './routes/dashboard.js';
import { reportRouter } from './routes/reports.js';
import { driverAppRouter } from './routes/driverApp.js';
import { trackingRouter } from './routes/tracking.js';
import { driverRouter } from './routes/drivers.js';
import { invitationRouter } from './routes/invitations.js';
import { locationRouter } from './routes/locations.js';
import { vehicleRouter } from './routes/vehicles.js';
import { memberRouter } from './routes/members.js';
import { transportRouter } from './routes/transports.js';
import './types/auth.js';

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: [env.CORS_ORIGIN, env.DRIVER_APP_ORIGIN], credentials: true }));
  app.use(express.json());
  app.use(cookieParser());
  if (!isTest) app.use(morgan(isProduction ? 'combined' : 'dev'));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/company', companyRouter);
  app.use('/api/members', memberRouter);
  app.use('/api/locations', locationRouter);
  app.use('/api/vehicles', vehicleRouter);
  app.use('/api/drivers', driverRouter);
  app.use('/api/transports', transportRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/reports', reportRouter);
  app.use('/api/tracking', trackingRouter);
  app.use('/api/driver', driverAppRouter);
  app.use('/api/assistant', assistantRouter);
  app.use('/api/invitations', invitationRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not Found' });
  });

  app.use(errorHandler);

  return app;
}
