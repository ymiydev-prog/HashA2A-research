import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { rmSync } from 'fs';
import { createDatabase } from '../../src/lib/db.js';
import { SessionRepository, type AgentSession } from '../../src/repositories/sessions.js';

describe('SessionRepository', () => {
  const dbPath = './tests/test-sessions.sqlite';
  let db: ReturnType<typeof createDatabase>;
  let repo: SessionRepository;

  beforeEach(() => {
    try { rmSync(dbPath); } catch {}
    db = createDatabase(dbPath);
    repo = new SessionRepository(db);
  });

  afterEach(() => {
    db.close();
    try { rmSync(dbPath); } catch {}
  });

  it('creates and retrieves a session', () => {
    const session: AgentSession = {
      id: 'session-1',
      payerAccountId: '0.0.12345',
      paid: false,
      content: null,
      summary: null,
      title: null,
      contentType: null,
      txId: null,
      messages: [{ role: 'system', content: 'test' }],
      steps: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    repo.save(session);
    const found = repo.getById('session-1');

    expect(found).not.toBeNull();
    expect(found?.payerAccountId).toBe('0.0.12345');
    expect(found?.messages).toEqual([{ role: 'system', content: 'test' }]);
  });

  it('updates an existing session', () => {
    const session: AgentSession = {
      id: 'session-2',
      payerAccountId: null,
      paid: false,
      content: null,
      summary: null,
      title: null,
      contentType: null,
      txId: null,
      messages: [{ role: 'system', content: 'test' }],
      steps: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    repo.save(session);
    session.paid = true;
    session.txId = '0.0.123@1234567890';
    repo.save(session);

    const found = repo.getById('session-2');
    expect(found?.paid).toBe(true);
    expect(found?.txId).toBe('0.0.123@1234567890');
  });
});
