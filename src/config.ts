import 'dotenv/config';
import { z } from 'zod';

const hederaAccountIdRegex = /^(0|0\.0\.\d+)$/;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().regex(/^\d+$/).transform(Number).default('3000'),
  HEDERA_NETWORK: z.enum(['mainnet', 'testnet', 'previewnet']).default('mainnet'),
  TREASURY_ACCOUNT_ID: z.string().regex(hederaAccountIdRegex, 'Invalid Hedera account id'),
  TREASURY_PRIVATE_KEY: z.string().min(20, 'Private key seems too short'),
  OPENAI_API_KEY: z.string().startsWith('sk-', 'OpenAI API key must start with sk-'),
  WALLETCONNECT_PROJECT_ID: z.string().min(10, 'WalletConnect project ID is required'),
  PAYMENT_AMOUNT_HBAR: z.string().regex(/^\d+(\.\d+)?$/).transform(Number).default('0.5'),
  YT_DLP_PATH: z.string().default('/home/yhas/.local/bin/yt-dlp'),
  FFMPEG_PATH: z.string().default('ffmpeg'),
  SQLITE_PATH: z.string().default('./data/sessions.sqlite'),
  RATE_LIMIT_WINDOW_MS: z.string().regex(/^\d+$/).transform(Number).default('60000'),
  RATE_LIMIT_MAX_REQUESTS: z.string().regex(/^\d+$/).transform(Number).default('30'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n  - ');
  throw new Error(`Invalid environment variables:\n  - ${issues}`);
}

const env = parsed.data;

export const config = {
  env: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  server: {
    port: env.PORT,
  },
  hedera: {
    network: env.HEDERA_NETWORK,
    treasuryAccountId: env.TREASURY_ACCOUNT_ID,
    treasuryPrivateKey: env.TREASURY_PRIVATE_KEY,
    nodeAccountId: '0.0.3',
  },
  openai: {
    apiKey: env.OPENAI_API_KEY,
    model: 'gpt-4o-mini',
  },
  payment: {
    amountHbar: env.PAYMENT_AMOUNT_HBAR,
    memo: 'Research Agent: summary payment',
  },
  walletconnect: {
    projectId: env.WALLETCONNECT_PROJECT_ID,
  },
  tools: {
    ytDlpPath: env.YT_DLP_PATH,
    ffmpegPath: env.FFMPEG_PATH,
    maxContentLength: 120_000,
    youtubePreviewLength: 200,
    whisperMaxAudioBytes: 24 * 1024 * 1024,
  },
  sqlite: {
    path: env.SQLITE_PATH,
  },
  rateLimit: {
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    maxRequests: env.RATE_LIMIT_MAX_REQUESTS,
  },
  log: {
    level: env.LOG_LEVEL,
  },
} as const;
