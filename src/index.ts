import express, { type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { config } from './config.js';
import { logger } from './lib/logger.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestLogger } from './middleware/request-logger.js';
import { healthRouter } from './routes/health.js';
import { agentRouter } from './routes/agent.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();

// Proxy for esm.sh dependencies used by the frontend
const esmProxy = async (req: Request, res: Response, next: NextFunction) => {
  const path = req.path;
  const isEsm =
    path.startsWith('/esm') || /^\/\@\w/.test(path) || /^\/(\w[\w.-]*@)/.test(path) || /^\/node\//.test(path);
  if (!isEsm) {
    next();
    return;
  }
  const esmPath = path.startsWith('/esm') ? req.url.slice(4) : req.url;
  try {
    const url = 'https://esm.sh' + esmPath;
    const resp = await fetch(url);
    if (!resp.ok) {
      res.status(resp.status).end();
      return;
    }
    const ct = resp.headers.get('content-type') || 'application/javascript';
    const body = await resp.text();
    res.set('Content-Type', ct);
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(body);
  } catch {
    next();
  }
};

// Security & performance middlewares
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: config.isProduction ? [/hasha2a\.com$/] : true }));
app.use(compression());
app.use(express.json({ limit: '2mb' }));
app.use(requestLogger);
app.use(esmProxy);

// Rate limiting
app.use(
  rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ error: 'Too many requests, please slow down.', code: 'TOO_MANY_REQUESTS' });
    },
  }),
);

// Static files
app.use(express.static(join(__dirname, '../static')));

// API routes
app.use(healthRouter);
app.use(agentRouter);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' });
});

// Error handling
app.use(errorHandler);

// Start server
const server = app.listen(config.server.port, () => {
  logger.info(`Research Agent running at http://localhost:${config.server.port}`);
});

// Graceful shutdown
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

function gracefulShutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down gracefully...');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });

  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10_000);
}
