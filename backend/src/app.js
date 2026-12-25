import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import morgan from 'morgan';
import { env } from './config/env.js';
import { AppError } from './utils/AppError.js';
import routes from './routes/index.routes.js';
import { notFound } from './middleware/notFound.middleware.js';
import { errorHandler } from './middleware/error.middleware.js';

const app = express();
app.disable('x-powered-by');
if (env.frontendOrigin) {
  app.use(cors({
    origin(origin, callback) {
      if (!origin || origin === env.frontendOrigin) return callback(null, true);
      return callback(new AppError(403, 'Origin not allowed'));
    },
    credentials: true,
  }));
}
app.use(express.json({ limit: '16kb' }));
app.use(express.urlencoded({ extended: true, limit: '16kb' }));
app.use(cookieParser());
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev', {
  skip: () => env.nodeEnv === 'test',
}));
app.use('/api/v1', routes);
app.use(notFound);
app.use(errorHandler);

export default app;
