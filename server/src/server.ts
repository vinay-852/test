import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startEscalationJob, stopEscalationJob } from './jobs/escalation.job.js';

async function main(): Promise<void> {
  await connectDatabase();
  const server = createApp().listen(env.PORT, () => {
    logger.info(`API ready on http://localhost:${env.PORT}/api/v1 · docs /api-docs`);
  });

  if (env.NODE_ENV !== 'test') startEscalationJob();

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    stopEscalationJob();
    server.close(() => {
      void disconnectDatabase().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Startup failed');
  process.exit(1);
});
