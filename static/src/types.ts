export interface AgentStep {
  tool: string;
  status: 'running' | 'done' | 'error';
  detail?: string;
}

export interface SummaryResult {
  summary: string;
  key_points: string[];
  sentiment: 'positive' | 'negative' | 'neutral';
  reading_time_minutes: number;
  tl_dr: string;
}

export interface AgentActionPay {
  type: 'pay';
  txBytes: string;
  amountHbar: number;
}

export interface AgentActionSummary {
  type: 'summary';
  summary: SummaryResult;
  content: string;
  title: string;
  contentType: string;
  contentLength: number;
  wordCount: number;
  txId: string;
}

export type AgentAction = AgentActionPay | AgentActionSummary | null;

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

export interface AgentRequest {
  message?: string;
  sessionId?: string;
  signedTxBytes?: string;
  payerAccountId?: string | null;
}

export interface AppConfig {
  walletconnectProjectId: string;
  network: string;
  paymentAmountHbar: number;
}
