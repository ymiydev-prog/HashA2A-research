import OpenAI from 'openai';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import type { SummaryResult } from '../types/index.js';

const SYSTEM_PROMPT = 'You are a research assistant that creates structured summaries. Always respond with valid JSON.';

const USER_PROMPT_TEMPLATE = (contentType: string, content: string) => `
Analyze the following ${contentType} content and provide a structured summary in JSON format:

CONTENT:
${content.slice(0, config.tools.maxContentLength)}

RESPONSE FORMAT (JSON):
{
    "summary": "2-3 paragraph summary of the main points",
    "key_points": ["Key point 1", "Key point 2", "Key point 3", "Key point 4", "Key point 5"],
    "sentiment": "positive|negative|neutral",
    "reading_time_minutes": <estimated reading time>,
    "tl_dr": "One sentence TL;DR"
}
`;

export class Summarizer {
  private readonly client: OpenAI;

  constructor() {
    this.client = new OpenAI({ apiKey: config.openai.apiKey });
  }

  async summarize(content: string, contentType: string): Promise<SummaryResult> {
    try {
      const response = await this.client.chat.completions.create({
        model: config.openai.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: USER_PROMPT_TEMPLATE(contentType, content) },
        ],
        temperature: 0.3,
        response_format: { type: 'json_object' },
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      return result as SummaryResult;
    } catch (err) {
      logger.error({ err, contentType }, 'Summarizer failed');
      throw err;
    }
  }
}
