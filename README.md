# Research Agent

AI-powered research summaries with Hedera micropayments. Get structured summaries of any URL (YouTube, articles, Reddit, GitHub, PDFs) for a small HBAR fee.

## Features

- **Single conversational agent** — one endpoint handles extraction, payment, and summarization
- **Multi-format content extraction** — YouTube (captions + Whisper fallback), articles, Reddit, GitHub, PDFs
- **AI-powered structured summaries** — GPT-4o-mini (TL;DR, key points, sentiment, reading time)
- **Hedera HBAR micropayments** — HashPack wallet integration with human-in-the-loop signing
- **Persistent sessions** — SQLite storage survives server restarts
- **Security** — input validation, rate limiting, helmet, CORS, compression
- **24h cache** for repeated URLs

## Quick Start

```bash
cp .env.example .env
# Edit .env with your credentials
npm install
npm run dev
```

Open http://localhost:3000 in your browser.

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `HEDERA_NETWORK` | yes | `mainnet` | `mainnet`, `testnet`, or `previewnet` |
| `TREASURY_ACCOUNT_ID` | yes | — | Hedera account receiving payments |
| `TREASURY_PRIVATE_KEY` | yes | — | ECDSA private key for the treasury account |
| `OPENAI_API_KEY` | yes | — | OpenAI API key |
| `WALLETCONNECT_PROJECT_ID` | yes | — | WalletConnect project ID |
| `PAYMENT_AMOUNT_HBAR` | no | `0.5` | Price per summary |
| `YT_DLP_PATH` | no | `/home/yhas/.local/bin/yt-dlp` | Path to yt-dlp binary |
| `FFMPEG_PATH` | no | `ffmpeg` | Path to ffmpeg binary |
| `SQLITE_PATH` | no | `./data/sessions.sqlite` | SQLite database path |
| `RATE_LIMIT_MAX_REQUESTS` | no | `30` | Max requests per window |
| `RATE_LIMIT_WINDOW_MS` | no | `60000` | Rate limit window |

## API

### `POST /api/v1/agent`

The single endpoint for the conversational agent.

#### Start a session

```json
{
  "message": "summarize this video https://www.youtube.com/watch?v=jNQXAC9IVRw",
  "payerAccountId": "0.0.12345"
}
```

Response when payment is required:

```json
{
  "sessionId": "...",
  "reply": "This service costs **0.5 HBAR**...",
  "agentSteps": [{ "tool": "request_payment", "status": "done" }],
  "action": {
    "type": "pay",
    "txBytes": "0x...",
    "amountHbar": 0.5
  }
}
```

#### Submit signed transaction

```json
{
  "sessionId": "...",
  "signedTxBytes": "0x...",
  "payerAccountId": "0.0.12345"
}
```

Response with summary:

```json
{
  "sessionId": "...",
  "reply": "Here is your AI summary...",
  "summary": {
    "summary": "...",
    "key_points": ["..."],
    "sentiment": "positive",
    "reading_time_minutes": 3,
    "tl_dr": "..."
  },
  "action": { "type": "summary", "..." }
}
```

### `GET /api/v1/health`

Health check.

### `GET /api/v1/config`

Public runtime configuration (WalletConnect project ID, network, payment amount).

## Tech Stack

- **Backend**: Node.js + TypeScript + Express
- **Persistence**: better-sqlite3
- **Validation**: Zod
- **Logging**: pino
- **Hedera**: `@hashgraph/sdk` + `hashconnect` v3
- **LLM**: OpenAI GPT-4o-mini
- **Frontend**: HTML + Tailwind CSS + TypeScript ES modules

## Scripts

```bash
npm run dev          # Start development server
npm run build        # Build backend and frontend
npm run build:frontend # Build frontend only
npm start            # Start production server
npm test             # Run tests
npm run typecheck    # TypeScript check without emit
```

## Docker

```bash
docker compose up -d
```

## Project Structure

```
src/
  index.ts              # Express app setup and server start
  config.ts             # Validated environment configuration
  lib/
    logger.ts           # pino logger
    errors.ts           # Custom error classes
    db.ts               # SQLite setup
  middleware/
    async-handler.ts    # Express async wrapper
    error-handler.ts    # Global error handler
    request-logger.ts   # Request logging
  repositories/
    sessions.ts         # SQLite session repository
  routes/
    agent.ts            # /api/v1/agent route
    health.ts           # /api/v1/health and /api/v1/config
  services/
    agent.ts            # Agent service (OpenAI tool loop)
    content-extractor.ts # URL content extraction
    summarizer.ts       # OpenAI summary generation
    hedera-payment.ts   # Hedera transaction handling
    cache.ts            # In-memory summary cache
  types/                # TypeScript types
  validators/           # Zod request validators
static/
  src/                  # Frontend TypeScript modules
  js/                   # Compiled frontend modules
  index.html            # Main UI
  css/style.css         # Custom styles
tests/                  # Vitest tests
```

## Bounty

Submitted for Hedera AI Agent Bounty - Week 4: Commerce Agent
