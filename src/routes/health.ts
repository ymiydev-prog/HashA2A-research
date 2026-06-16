import { Router } from 'express';
import { config } from '../config.js';

export const healthRouter = Router();

healthRouter.get('/api/v1/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: config.env,
    network: config.hedera.network,
  });
});

healthRouter.get('/api/v1/config', (_req, res) => {
  res.json({
    walletconnectProjectId: config.walletconnect.projectId,
    network: config.hedera.network,
    paymentAmountHbar: config.payment.amountHbar,
  });
});
