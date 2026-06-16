import { randomUUID } from 'crypto';
import OpenAI from 'openai';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import type { SessionRepository, AgentSession } from '../repositories/sessions.js';
import { ContentExtractor } from './content-extractor.js';
import { Summarizer } from './summarizer.js';
import { HederaPaymentService } from './hedera-payment.js';
import type { AgentStep, AgentAction, AgentResponse } from '../types/index.js';

const tools = [
  {
    type: 'function' as const,
    function: {
      name: 'extract_url',
      description: 'Extract content from any URL. If the user has NOT paid yet, returns a free preview (title, type, word count). After payment, call it again to get the full content.',
      parameters: {
        type: 'object',
        properties: { url: { type: 'string', description: 'The full URL' } },
        required: ['url'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'request_payment',
      description: 'Request HBAR payment from the user for premium services. Call this BEFORE extract_url if the user wants a summary or full analysis.',
      parameters: {
        type: 'object',
        properties: { reason: { type: 'string', description: 'What the payment is for' } },
        required: ['reason'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'generate_summary',
      description: 'Generate a structured AI summary from previously extracted content. Call only AFTER payment has been made and extract_url returned full content.',
      parameters: { type: 'object', properties: {} },
    },
  },
];

const SYSTEM_PROMPT = `You are Research Agent, an AI assistant that helps users research web content.

CAPABILITIES:
- Extract content from YouTube, articles, Reddit, GitHub, PDFs
- Generate AI summaries (${config.payment.amountHbar} HBAR)
- Answer questions about content

WORKFLOW RULES — FOLLOW STRICTLY:
1. If the user just wants a free preview/transcription: call extract_url, show the preview (title + type + word count + first ${config.tools.youtubePreviewLength} chars), and ask if they want to pay for full access.
2. If the user asks for a summary, analysis, or full content: call request_payment FIRST. Do NOT call extract_url before payment.
3. After payment is confirmed: call extract_url to get full content, then call generate_summary.
4. If they ask follow-up questions about already-paid content: answer from memory.`;

export class AgentService {
  private readonly openai: OpenAI;
  private readonly extractor: ContentExtractor;
  private readonly summarizer: Summarizer;
  private readonly paymentService: HederaPaymentService;

  constructor(private readonly sessions: SessionRepository) {
    this.openai = new OpenAI({ apiKey: config.openai.apiKey });
    this.extractor = new ContentExtractor();
    this.summarizer = new Summarizer();
    this.paymentService = new HederaPaymentService();
  }

  async processMessage(
    sessionId: string | undefined,
    message: string | undefined,
    signedTxBytes: string | undefined,
    payerAccountId: string | null | undefined,
  ): Promise<AgentResponse> {
    const session = await this.getOrCreateSession(sessionId, payerAccountId);
    const steps: AgentStep[] = [];

    if (signedTxBytes) {
      await this.handleSignedTransaction(session, signedTxBytes, steps);
    } else if (message) {
      session.messages.push({ role: 'user', content: message });
    }

    await this.saveSession(session);
    return this.runAgentLoop(session, steps);
  }

  private async getOrCreateSession(
    sessionId: string | undefined,
    payerAccountId: string | null | undefined,
  ): Promise<AgentSession> {
    if (sessionId) {
      const existing = this.sessions.getById(sessionId);
      if (existing) {
        if (payerAccountId && !existing.payerAccountId) {
          existing.payerAccountId = payerAccountId;
        }
        return existing;
      }
    }

    const session: AgentSession = {
      id: sessionId || randomUUID(),
      payerAccountId: payerAccountId || null,
      paid: false,
      content: null,
      summary: null,
      title: null,
      contentType: null,
      txId: null,
      messages: [{ role: 'system', content: SYSTEM_PROMPT }],
      steps: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.sessions.save(session);
    return session;
  }

  private async saveSession(session: AgentSession): Promise<void> {
    session.updatedAt = new Date();
    this.sessions.save(session);
  }

  private async handleSignedTransaction(
    session: AgentSession,
    signedTxBytes: string,
    steps: AgentStep[],
  ): Promise<void> {
    try {
      const result = await this.paymentService.verifyAndSubmit(signedTxBytes);
      session.txId = result.txId;
      session.paid = true;
      session.messages.push({
        role: 'system',
        content: `Payment of ${config.payment.amountHbar} HBAR verified successfully! Transaction: ${result.txId}. The user has paid. Now you MUST call extract_url to get the full content, then call generate_summary.`,
      });
      session.messages.push({
        role: 'user',
        content: 'Payment completed. Please proceed with the analysis.',
      });
      steps.push({ tool: 'verify_payment', status: 'done', detail: result.txId });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      logger.error({ err, sessionId: session.id }, 'Payment verification failed');
      session.messages.push({
        role: 'system',
        content: `Payment verification FAILED: ${message}. Ask the user to try again.`,
      });
      steps.push({ tool: 'verify_payment', status: 'error', detail: message });
    }
  }

  private async runAgentLoop(session: AgentSession, steps: AgentStep[]): Promise<AgentResponse> {
    let maxTurns = 6;

    while (maxTurns-- > 0) {
      const response = await this.openai.chat.completions.create({
        model: config.openai.model,
        messages: session.messages as OpenAI.Chat.ChatCompletionMessageParam[],
        tools,
        tool_choice: 'auto',
        temperature: 0.3,
      });

      const choice = response.choices[0];
      const msg = choice.message;

      if (msg.content && !msg.tool_calls) {
        session.messages.push({ role: 'assistant', content: msg.content });
        await this.saveSession(session);
        return this.buildResponse(session, msg.content, steps, null);
      }

      if (msg.tool_calls) {
        for (const call of msg.tool_calls) {
          const args = JSON.parse(call.function.arguments);
          session.messages.push({ role: 'assistant', content: null, tool_calls: [call] });

          const result = await this.executeTool(session, call.function.name, args, steps);
          session.messages.push({ role: 'tool', content: result.content, tool_call_id: call.id });

          if (result.action) {
            await this.saveSession(session);
            return this.buildResponse(session, result.reply || '', steps, result.action);
          }
        }
        await this.saveSession(session);
      }
    }

    return this.buildResponse(session, 'I was unable to complete the task. Please try again.', steps, null);
  }

  private async executeTool(
    session: AgentSession,
    name: string,
    args: Record<string, unknown>,
    steps: AgentStep[],
  ): Promise<{ content: string; reply?: string; action?: AgentAction }> {
    switch (name) {
      case 'extract_url':
        return this.executeExtractUrl(session, String(args.url), steps);
      case 'request_payment':
        return this.executeRequestPayment(session, String(args.reason), steps);
      case 'generate_summary':
        return this.executeGenerateSummary(session, steps);
      default:
        return { content: `Unknown tool: ${name}`, reply: `Unknown tool: ${name}` };
    }
  }

  private async executeExtractUrl(
    session: AgentSession,
    url: string,
    steps: AgentStep[],
  ): Promise<{ content: string; reply?: string; action?: AgentAction }> {
    steps.push({ tool: 'extract_url', status: 'running', detail: url });

    if (session.content && session.contentType) {
      steps[steps.length - 1].status = 'done';
      steps[steps.length - 1].detail = 'Already extracted';
      return {
        content: `Content already extracted: ${session.title} (${session.contentType}, ${session.content.length} chars). Proceed to generate_summary.`,
      };
    }

    try {
      const data = await this.extractor.extract(url);
      session.title = data.title;
      session.contentType = data.type;

      if (session.paid) {
        session.content = data.content;
        const wordCount = data.content.split(/\s+/).filter(Boolean).length;
        const toolResult = [
          'Full content extracted (payment verified).',
          `Title: ${data.title}`,
          `Type: ${data.type}`,
          `Content length: ${data.content.length} characters`,
          `Word count: ${wordCount}`,
          '',
          data.content.slice(0, config.tools.maxContentLength),
        ].join('\n');
        steps[steps.length - 1].status = 'done';
        return { content: toolResult };
      }

      const preview = data.content.slice(0, config.tools.youtubePreviewLength);
      const wc = data.content.split(/\s+/).filter(Boolean).length;
      const toolResult = [
        'FREE PREVIEW (payment required for full content):',
        `Title: ${data.title}`,
        `Type: ${data.type}`,
        `Total: ${data.content.length} chars / ${wc} words`,
        `Preview: ${preview}${data.content.length > config.tools.youtubePreviewLength ? '...' : ''}`,
        '',
        'Tell the user this is a preview. To unlock full content and AI summary, use request_payment.',
      ].join('\n');
      steps[steps.length - 1].status = 'done';
      return { content: toolResult };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      logger.error({ err, url, sessionId: session.id }, 'Content extraction failed');
      steps[steps.length - 1].status = 'error';
      steps[steps.length - 1].detail = message;
      return { content: `Error extracting content: ${message}` };
    }
  }

  private executeRequestPayment(
    session: AgentSession,
    reason: string,
    steps: AgentStep[],
  ): { content: string; reply: string; action: AgentAction } {
    steps.push({ tool: 'request_payment', status: 'running', detail: reason });

    if (session.paid) {
      steps[steps.length - 1].status = 'done';
      steps[steps.length - 1].detail = 'Already paid';
      return {
        content: `Payment already verified (tx: ${session.txId}). Proceed to extract_url and generate_summary.`,
        reply: 'Payment is already confirmed. I will now extract the full content and generate the summary.',
        action: null,
      };
    }

    if (!session.payerAccountId) {
      steps[steps.length - 1].status = 'error';
      steps[steps.length - 1].detail = 'No payer account';
      return {
        content: 'Cannot process payment: no wallet connected. Ask the user to connect their wallet first.',
        reply: 'Please connect your HashPack wallet first, then send your request again.',
        action: null,
      };
    }

    try {
      const { txBytes, amountHbar } = this.paymentService.createPaymentTransaction(session.payerAccountId);
      steps[steps.length - 1].status = 'done';
      const reply = `This service costs **${amountHbar} HBAR**. It covers: full content extraction + AI summary (TL;DR, key points, sentiment). Click Pay to approve in HashPack.`;

      return {
        content: `Payment request created: ${amountHbar} HBAR. Waiting for user.`,
        reply,
        action: { type: 'pay', txBytes, amountHbar },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      logger.error({ err, sessionId: session.id }, 'Payment request creation failed');
      steps[steps.length - 1].status = 'error';
      steps[steps.length - 1].detail = message;
      return {
        content: `Payment request failed: ${message}. Inform the user.`,
        reply: 'Sorry, I could not create the payment request. Please try again later.',
        action: null,
      };
    }
  }

  private async executeGenerateSummary(
    session: AgentSession,
    steps: AgentStep[],
  ): Promise<{ content: string; reply?: string; action?: AgentAction }> {
    steps.push({ tool: 'generate_summary', status: 'running' });

    if (!session.paid) {
      steps[steps.length - 1].status = 'error';
      return { content: 'Cannot generate summary: payment not received. Call request_payment first.' };
    }

    if (!session.content) {
      steps[steps.length - 1].status = 'error';
      return { content: 'Full content not available yet. Call extract_url first to get the content.' };
    }

    try {
      const summary = await this.summarizer.summarize(session.content, session.contentType || 'article');
      session.summary = summary;
      steps[steps.length - 1].status = 'done';
      const wordCount = session.content.split(/\s+/).filter(Boolean).length;
      const reply = `Here is your AI summary:\n\nTL;DR: ${summary.tl_dr}\n\n${summary.summary}`;

      return {
        content: `Summary generated.\nTL;DR: ${summary.tl_dr}\nSentiment: ${summary.sentiment}\nReading time: ${summary.reading_time_minutes} min`,
        reply,
        action: {
          type: 'summary',
          summary,
          content: session.content,
          title: session.title || '',
          contentType: session.contentType || 'article',
          contentLength: session.content.length,
          wordCount,
          txId: session.txId || '',
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      logger.error({ err, sessionId: session.id }, 'Summary generation failed');
      steps[steps.length - 1].status = 'error';
      steps[steps.length - 1].detail = message;
      return { content: `Summary generation failed: ${message}` };
    }
  }

  private buildResponse(
    session: AgentSession,
    reply: string,
    steps: AgentStep[],
    action: AgentAction,
  ): AgentResponse {
    return {
      sessionId: session.id,
      reply,
      content: session.content || undefined,
      summary: session.summary,
      txId: session.txId,
      contentType: session.contentType || undefined,
      contentLength: session.content?.length,
      wordCount: session.content?.split(/\s+/).filter(Boolean).length,
      title: session.title || undefined,
      agentSteps: steps.length > 0 ? steps : undefined,
      action,
    };
  }
}
