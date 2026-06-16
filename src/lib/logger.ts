import pino from 'pino';
import { config } from '../config.js';

export const logger = pino({
  level: config.log.level,
  transport: config.isProduction
    ? undefined
    : {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:standard', ignore: 'pid,hostname' },
      },
});
