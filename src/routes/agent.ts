import { Router } from 'express';
import { AgentService } from '../services/agent.js';
import { validateAgentRequest } from '../validators/agent.js';
import { createDatabase } from '../lib/db.js';
import { SessionRepository } from '../repositories/sessions.js';
import { asyncHandler } from '../middleware/async-handler.js';
import type { AgentResponse } from '../types/index.js';

const db = createDatabase();
const sessions = new SessionRepository(db);
const agent = new AgentService(sessions);

export const agentRouter = Router();

agentRouter.post(
  '/api/v1/agent',
  asyncHandler(async (req, res) => {
    const body = validateAgentRequest(req.body);
    const result = await agent.processMessage(
      body.sessionId,
      body.message,
      body.signedTxBytes,
      body.payerAccountId,
    );

    const response: AgentResponse = {
      sessionId: result.sessionId,
      reply: result.reply,
      content: result.content,
      summary: result.summary,
      txId: result.txId,
      contentType: result.contentType,
      contentLength: result.contentLength,
      wordCount: result.wordCount,
      title: result.title,
      agentSteps: result.agentSteps,
      action: result.action,
    };

    res.json(response);
  }),
);
