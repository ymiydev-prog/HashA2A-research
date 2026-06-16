import { z } from 'zod';
import { BadRequestError } from '../lib/errors.js';

const hederaAccountIdRegex = /^(0|0\.0\.\d+)$/;

export const agentRequestSchema = z.object({
  message: z.string().max(4000).optional(),
  sessionId: z.string().uuid().optional(),
  signedTxBytes: z.string().min(10).optional(),
  payerAccountId: z.string().regex(hederaAccountIdRegex).optional().nullable(),
});

export type ValidatedAgentRequest = z.infer<typeof agentRequestSchema>;

export function validateAgentRequest(body: unknown): ValidatedAgentRequest {
  const parsed = agentRequestSchema.safeParse(body);
  if (!parsed.success) {
    throw new BadRequestError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', '));
  }

  const data = parsed.data;
  if (!data.message && !data.signedTxBytes) {
    throw new BadRequestError('Either message or signedTxBytes is required');
  }

  return data;
}
