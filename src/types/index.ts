export type ContentType = 'youtube' | 'article' | 'pdf' | 'reddit' | 'github';

export interface ContentData {
  type: ContentType;
  title: string;
  content: string;
  metadata: Record<string, unknown>;
}

export interface SummaryResult {
  summary: string;
  key_points: string[];
  sentiment: 'positive' | 'negative' | 'neutral';
  reading_time_minutes: number;
  tl_dr: string;
}

export interface CachedSummary {
  url: string;
  title: string;
  contentType: string;
  summary: SummaryResult;
  createdAt: Date;
}

export interface AgentStep {
  tool: string;
  status: 'running' | 'done' | 'error';
  detail?: string;
}

export type AgentAction =
  | { type: 'pay'; txBytes: string; amountHbar: number }
  | { type: 'summary'; summary: SummaryResult; content: string; title: string; contentType: string; contentLength: number; wordCount: number; txId: string }
  | null;

export interface AgentRequest {
  message: string;
  sessionId?: string;
  signedTxBytes?: string;
}

export interface AgentResponse {
  sessionId: string;
  reply: string;
  content?: string;
  summary?: SummaryResult | null;
  txId?: string | null;
  contentType?: string;
  contentLength?: number;
  wordCount?: number;
  title?: string;
  agentSteps?: AgentStep[];
  action: AgentAction;
}
