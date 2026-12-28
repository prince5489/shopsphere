import { createApp } from './app';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/database';
import { disconnectRedis, getRedisClient } from './config/redis';
import { logger } from './config/logger';
import { startBackgroundJobs, stopBackgroundJobs } from './jobs/scheduler';

async function bootstrap() {
  await connectDatabase();
  getRedisClient(); // Initialize non-blocking Redis connection

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(
      `🚀 ShopSphere API listening on ${env.BACKEND_URL} (Swagger docs: ${env.BACKEND_URL}/api/v1/docs)`
    );
  });

  startBackgroundJobs();

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    stopBackgroundJobs();
    server.close(async () => {
      await Promise.allSettled([disconnectDatabase(), disconnectRedis()]);
      logger.info('Shutdown complete');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  process.exit(1);
});
