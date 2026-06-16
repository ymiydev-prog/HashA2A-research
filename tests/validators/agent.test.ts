import { describe, it, expect } from 'vitest';
import { validateAgentRequest } from '../../src/validators/agent.js';

describe('validateAgentRequest', () => {
  it('accepts a valid message request', () => {
    const result = validateAgentRequest({
      message: 'summarize this video https://youtube.com/watch?v=abc',
      payerAccountId: '0.0.12345',
    });
    expect(result.message).toBe('summarize this video https://youtube.com/watch?v=abc');
    expect(result.payerAccountId).toBe('0.0.12345');
  });

  it('accepts a signed transaction request', () => {
    const result = validateAgentRequest({
      sessionId: '550e8400-e29b-41d4-a716-446655440000',
      signedTxBytes: 'deadbeef1234567890',
      payerAccountId: '0.0.12345',
    });
    expect(result.signedTxBytes).toBe('deadbeef1234567890');
  });

  it('rejects empty requests', () => {
    expect(() => validateAgentRequest({})).toThrow('Either message or signedTxBytes is required');
  });

  it('rejects invalid Hedera account ids', () => {
    expect(() => validateAgentRequest({ message: 'hi', payerAccountId: 'bad-account' })).toThrow();
  });

  it('rejects messages that are too long', () => {
    expect(() => validateAgentRequest({ message: 'x'.repeat(4001) })).toThrow();
  });
});
