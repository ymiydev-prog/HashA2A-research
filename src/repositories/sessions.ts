import type { DatabaseInstance } from '../lib/db.js';
import type { AgentStep, SummaryResult } from '../types/index.js';

export interface AgentSessionRow {
  id: string;
  payer_account_id: string | null;
  paid: number;
  content: string | null;
  summary: string | null;
  title: string | null;
  content_type: string | null;
  tx_id: string | null;
  messages: string;
  created_at: string;
  updated_at: string;
}

export interface AgentSession {
  id: string;
  payerAccountId: string | null;
  paid: boolean;
  content: string | null;
  summary: SummaryResult | null;
  title: string | null;
  contentType: string | null;
  txId: string | null;
  messages: { role: string; content?: string | null; tool_calls?: unknown; tool_call_id?: string }[];
  steps: AgentStep[];
  createdAt: Date;
  updatedAt: Date;
}

function parseRow(row: AgentSessionRow): AgentSession {
  return {
    id: row.id,
    payerAccountId: row.payer_account_id,
    paid: Boolean(row.paid),
    content: row.content,
    summary: row.summary ? (JSON.parse(row.summary) as SummaryResult) : null,
    title: row.title,
    contentType: row.content_type,
    txId: row.tx_id,
    messages: JSON.parse(row.messages) as AgentSession['messages'],
    steps: [],
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class SessionRepository {
  constructor(private readonly db: DatabaseInstance) {}

  getById(id: string): AgentSession | null {
    const row = this.db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as AgentSessionRow | undefined;
    return row ? parseRow(row) : null;
  }

  create(session: AgentSession): void {
    const stmt = this.db.prepare(`
      INSERT INTO sessions (id, payer_account_id, paid, content, summary, title, content_type, tx_id, messages, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      session.id,
      session.payerAccountId,
      session.paid ? 1 : 0,
      session.content,
      session.summary ? JSON.stringify(session.summary) : null,
      session.title,
      session.contentType,
      session.txId,
      JSON.stringify(session.messages),
      session.createdAt.toISOString(),
      session.updatedAt.toISOString(),
    );
  }

  update(session: AgentSession): void {
    const stmt = this.db.prepare(`
      UPDATE sessions SET
        payer_account_id = ?,
        paid = ?,
        content = ?,
        summary = ?,
        title = ?,
        content_type = ?,
        tx_id = ?,
        messages = ?,
        updated_at = ?
      WHERE id = ?
    `);
    stmt.run(
      session.payerAccountId,
      session.paid ? 1 : 0,
      session.content,
      session.summary ? JSON.stringify(session.summary) : null,
      session.title,
      session.contentType,
      session.txId,
      JSON.stringify(session.messages),
      new Date().toISOString(),
      session.id,
    );
  }

  save(session: AgentSession): void {
    const existing = this.getById(session.id);
    if (existing) {
      this.update(session);
    } else {
      this.create(session);
    }
  }

  deleteOld(maxAgeMs = 7 * 24 * 60 * 60 * 1000): void {
    const cutoff = new Date(Date.now() - maxAgeMs).toISOString();
    const result = this.db.prepare("DELETE FROM sessions WHERE updated_at < ?").run(cutoff);
    if (result.changes > 0) {
      // eslint-disable-next-line no-console
      console.log(`Cleaned up ${result.changes} old sessions`);
    }
  }
}
