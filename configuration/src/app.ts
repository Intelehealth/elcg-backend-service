import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { env } from '@/config/env';
import { logger } from '@/utils/logger';
import { requestId } from '@/middleware/request-id';
import { errorHandler, notFoundHandler } from '@/middleware/error-handler';
import healthRoutes from '@/modules/health/health.routes';
import docsRoutes from '@/modules/docs/docs.routes';
import masterDataRoutes from '@/modules/master-data/master-data.routes';
import configRoutes from '@/modules/config/config.routes';
import themeConfigRoutes from '@/modules/theme-config/theme-config.routes';
import patientRegistrationRoutes from '@/modules/patient-registration/patient-registration.routes';
import featuresRoutes from '@/modules/features/features.routes';
import visitDetailsRoutes from '@/modules/visit-details/visit-details.routes';
import stage3Routes from '@/modules/stage3/stage3.routes';
import stage4Routes from '@/modules/stage4/stage4.routes';
import localeRoutes from '@/modules/locale/locale.routes';
import { PUBLIC_DIR } from '@/utils/public-dir';
import '@/db/models';

export function createApp(): Application {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id ?? '',
      customLogLevel: (_req, res) =>
        res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
    }),
  );

  app.use('/', healthRoutes);
  app.use('/', docsRoutes);
  app.use('/config', masterDataRoutes);

  /*
   * The config bundle, branding, patient registration, features (ported from IH), visit
   * details, Stage 3, Stage 4, locale.
   */
  app.use('/api/config', configRoutes);
  app.use('/api/themeConfig', themeConfigRoutes);
  app.use('/api/pr', patientRegistrationRoutes);
  app.use('/api/feature', featuresRoutes);
  app.use('/api/visitDetails', visitDetailsRoutes);
  app.use('/api/stage3', stage3Routes);
  app.use('/api/stage4', stage4Routes);
  app.use('/api/locale', localeRoutes);

  /*
   * Uploaded theme images and published bundles, served as IH serves `dist/public`
   * (`/assets/images/logo-….png`). Cross-origin so the web app on another host can
   * render the logos; helmet's default would block it.
   */
  app.use(
    express.static(PUBLIC_DIR, {
      index: false,
      setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
