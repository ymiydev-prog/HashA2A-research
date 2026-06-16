import type { AgentRequest, AgentResponse, AppConfig } from './types.js';

function handleFetchError(err: unknown): never {
  if (err instanceof TypeError) {
    throw new Error('Cannot connect to server. Please make sure the backend is running.');
  }
  throw err;
}

export async function fetchConfig(): Promise<AppConfig> {
  try {
    const res = await fetch('/api/v1/config');
    if (!res.ok) throw new Error('Could not load app configuration');
    return res.json();
  } catch (err) {
    handleFetchError(err);
  }
}

export async function sendAgentMessage(request: AgentRequest): Promise<AgentResponse> {
  try {
    const res = await fetch('/api/v1/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  } catch (err) {
    handleFetchError(err);
  }
}
