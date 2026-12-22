import { pino } from 'pino';
import { isProd, isTest } from './env.js';

export const logger = pino({
  level: isTest ? 'silent' : isProd ? 'info' : 'debug',
  redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash'],
  ...(isProd ? {} : { transport: { target: 'pino-pretty', options: { colorize: true } } }),
});
