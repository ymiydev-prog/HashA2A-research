## Goal
- Build an AI research agent that extracts content from any URL (YouTube, articles, Reddit, GitHub, PDFs), generates structured summaries via GPT-4o-mini, and charges 0.5 HBAR micropayments via HashPack wallet on Hedera — all through a single conversational interface where the agent autonomously decides when to extract, when to request payment, and when to summarize.

## Constraints & Preferences
- Target bounty: Week 4 "Hedera Commerce Agent" on ai-bounties.hedera.com ($1,000 HBAR)
- Payment token: HBAR
- Backend language: Node.js/TypeScript
- **Pay-first model**: agent must request payment BEFORE expensive extraction (yt-dlp, Whisper); free preview only (200 chars) before payment
- **Single agent endpoint**: `POST /api/v1/agent` replaces old 4-endpoint wizard (summarize, create-transaction, verify-payment, chat)
- **Conversational UX**: user pastes URL or types request → agent decides tools → pay button appears inline → agent continues after payment
- Frontend: HTML + Tailwind CSS + Vanilla JS (no frameworks)
- Deploy target: hasha2a.com VPS
- Dependencies (hashconnect v3, @hashgraph/sdk) served via built-in esm.sh proxy on `/esm/*` and catch-all for sub-imports

## Progress
### Done
- Full project structure with Express + TypeScript + all services
- **Single agent endpoint** `POST /api/v1/agent` with OpenAI function calling (3 tools: `extract_url`, `request_payment`, `generate_summary`)
- Agent has conversation memory per session (in-memory Map) with tool loop (max 6 turns)
- **Pay-first flow**: agent requests payment BEFORE extracting full content; `extract_url` returns preview only (200 chars) if `session.paid === false`; full content only after payment
- After payment verification: `session.paid = true`, agent calls `extract_url` for full content then `generate_summary`
- Old routes deleted: `src/routes/summarize.ts`, `chat.ts`, `payment.ts`
- WalletConnect Project ID `96320f1595df167c51d6e9b7f56640d8` served from `.env` via `GET /api/v1/config`
- HashPack wallet connection works via hashconnect v3 (openPairingModal + pairingEvent)
- Signing flow: backend freezes tx with user as payer + single node (0.0.3) via `HederaPaymentService.createPaymentTransaction()` → frontend `signAndReturnTransaction` → backend `verifyAndSubmit()`
- **YouTube caption extraction**: yt-dlp 2026.03.17 downloads VTT subtitles, parsed with `parseVtt()`. Language priority: es → en → pt → fr → de → ja → ko. Fallback 1: youtube-captions-scraper. Fallback 2: youtubetranscript.com. Fallback 3: **Whisper API** (download audio → OpenAI whisper-1). Fallback 4: generic placeholder.
- **Whisper fallback**: `extractWithWhisper()` downloads audio via yt-dlp (`--audio-format mp3 --audio-quality 64K`), if >24MB compresses with ffmpeg (`-b:a 16K -ar 16000 -ac 1`), transcribes with OpenAI Whisper
- **Reddit extractor**: `extractReddit()` fetches `.json` endpoint (post + comments). Falls back to article extractor if blocked.
- **GitHub extractor**: `extractGitHub()` fetches raw README.md from master/main branch
- Summarizer: GPT-4o-mini with JSON output, 120K chars limit
- Content stats (word count, char count) on summary card
- Download buttons: DOC (msword Blob) + **PDF via jsPDF** (`doc.html()` generates real multi-page PDF, fallback to window.print)
- **Frontend**: single chat interface with message bubbles, agent steps display, inline Pay button, rich summary card with Copy/DOC/PDF, wallet connect in header, toast notifications
- esm.sh proxy catches scoped (`/@org/pkg@ver`), unscoped (`/pkg@ver`), and Node polyfills (`/node/...`)
- **Pay button fix**: Replaced `onclick="doPay()"` attribute handler (fails in module script scope) with `btn.onclick = async () => {...}` closure, eliminating `window.doPay` / `window.__pendingPay` globals. All state (`txBytes`, `sessionId`, `accountIds`) captured via closure.

### Blocked
- Reddit blocks automated `.json` requests with verification page — falls back to article scraper (low quality content)
- Server may crash silently on yt-dlp / OpenAI timeout — exact cause undetermined

## Key Decisions
- **Single agent endpoint** over multi-route wizard: user gives URL/message → agent decides tools autonomously via function calling. Old endpoints deleted.
- **Pay-first** over extract-first: agent must NOT extract expensive content before payment. `extract_url` returns preview only (200 chars) unless `session.paid === true`. Prevents abuse.
- **Tool loop pausable**: when agent calls `request_payment`, the loop breaks and returns `action: { type: 'pay', txBytes, amountHbar }`. Frontend shows Pay button. After user signs and sends back, agent verifies and resumes loop (extract_url → generate_summary).
- **System prompt enforces rules**: LLM instructed to call `request_payment` FIRST for summaries, `extract_url` only after payment.
- **`btn.onclick` over `onclick` attribute**: Inline `onclick="doPay()"` in innerHTML fails to resolve function references in module script scope; DOM property assignment (`btn.onclick = fn`) works correctly.
- Use deprecated `hashconnect` v3 because it works with 1-click HashPack pairing.
- Backend freezes the transaction (user as payer, single node 0.0.3) so hashconnect's `signAndReturnTransaction` only needs to add signature — avoids `getChainIdFromSession` bug.
- **Built-in CDN proxy** over direct esm.sh CDN: esm.sh had `ERR_CONNECTION_CLOSED` in user's browser; jsdelivr `/+esm` fails on `@hiero-ledger` npm aliases.

## Next Steps
1. Test full pay → sign → summary flow end-to-end in browser
2. Deploy to hasha2a.com with real mainnet credentials
3. Record video demo and submit to ai-bounties.hedera.com

## Critical Context
- `hashconnect` v3 deprecated; `signAndReturnTransaction` works, `signWithSigner` has `getChainIdFromSession` bug (null `session.namespaces.hedera.chains`)
- `freezeWith(client)` sets operator as payer — must call `setTransactionId(TransactionId.generate(userAccountId))` before freeze
- Hedera network max `transactionValidDuration` is 180 seconds
- yt-dlp path: `/home/yhas/.local/bin/yt-dlp` (pip-installed, 2026.03.17)
- Whisper requires ffmpeg (`/usr/bin/ffmpeg` v6.1.5) for audio compression if >24MB
- esm.sh proxy regexes: `/^\/@\w/` (scoped), `/^\/(\w[\w.-]*@)/` (unscoped with version), `/^\/node\//` (Node polyfills)
- `debugger` in esm.sh hashconnect build stops once on init — press F8 to continue
- Zombie `npx tsx` processes accumulate — use `fuser -k 3000/tcp` to free port

## Relevant Files
- `static/index.html`: single chat interface, wallet connect header, inline pay button (`addPayButton` uses `btn.onclick` closure), summary cards, agent steps, copy/DOC/PDF
- `src/index.ts`: Express server with esm.sh proxy, static files, registers only `healthRouter` + `agentRouter`
- `src/services/agent.ts`: AgentSession with `paid: boolean`, OpenAI tool loop (extract_url, request_payment, generate_summary), pausable payment flow, paywall enforcement
- `src/routes/agent.ts`: `POST /api/v1/agent` — single unified endpoint
- `src/services/content-extractor.ts`: `extractYouTube()` (yt-dlp + scraper + transcript.com + Whisper), `extractReddit()`, `extractGitHub()`, `extractArticle()`, `extractPdf()`
- `src/services/hedera-payment.ts`: `createPaymentTransaction(payer)` and `verifyAndSubmit(signedHex)`
- `src/services/summarizer.ts`: GPT-4o-mini with JSON output
- `src/services/cache.ts`: node-cache with SHA-256 normalization, pending requests (300s TTL)
- `src/types/index.ts`: AgentRequest, AgentResponse, AgentAction, AgentStep, ContentData, SummaryResult
- `src/routes/health.ts`: only other route besides agent
- `static/css/style.css`: slideIn animation, fadeSlide animation
- `.env`: mainnet credentials (TREASURY_ACCOUNT_ID=0.0.603064)
