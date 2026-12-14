import fs from 'fs';
import http from 'http';
import https from 'https';
import { createApp } from '@/app';
import { env } from '@/config/env';
import { logger } from '@/utils/logger';
import { connectDb, sequelize } from '@/db/sequelize';
import '@/db/models';

/**
 * Production terminates TLS itself, as portal and auth-gateway do, with the key / cert pair
 * mounted into the container. Every other NODE_ENV serves plain HTTP (local dev, tests).
 */
function createServer(app: http.RequestListener): http.Server | https.Server {
  if (env.NODE_ENV === 'production') {
    return https.createServer(
      {
        key: fs.readFileSync(env.SSL_KEY_PATH as string),
        cert: fs.readFileSync(env.SSL_CERT_PATH as string),
      },
      app,
    );
  }
  return http.createServer(app);
}

async function main(): Promise<void> {
  const app = createApp();

  try {
    await connectDb();
  } catch (err) {
    logger.warn({ err }, 'DB not reachable on boot — continuing; /health will report degraded.');
  }

  const server = createServer(app).listen(env.PORT, () => {
    const protocol = env.NODE_ENV === 'production' ? 'https' : 'http';
    logger.info(
      `🚀 configuration listening on ${protocol}://0.0.0.0:${env.PORT} (${env.NODE_ENV})`,
    );
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Shutting down…');
    server.close(() => logger.info('HTTP server closed'));
    await sequelize.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void main();
