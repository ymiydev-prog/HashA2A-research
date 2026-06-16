# Agent Guide

## Project Overview
Research Agent is a Node.js/TypeScript application that extracts content from URLs, generates AI summaries via OpenAI, and charges HBAR micropayments through Hedera/HashPack.

## Architecture
- **Single agent endpoint**: `POST /api/v1/agent` handles the entire conversation flow.
- **Pay-first model**: The agent requests payment BEFORE performing expensive extraction.
- **Persistent sessions**: Sessions are stored in SQLite (`better-sqlite3`), not in memory.
- **Frontend**: TypeScript ES modules in `static/src/`, compiled by esbuild to `static/js/`.

## Conventions
- Use Zod for all input validation.
- Use custom `AppError` classes for expected errors; the global error handler converts them to JSON.
- Use `logger` from `src/lib/logger.ts` instead of `console.log`.
- Prefer typed interfaces over `any`.
- Keep business logic in `src/services/` and data access in `src/repositories/`.
- Use `asyncHandler` for async Express route handlers.

## Build & Run
```bash
npm install
npm run build       # Build backend + frontend
npm run dev         # Development with tsx watch
npm test            # Run vitest suite
npm run typecheck   # TypeScript check
```

## Environment
Copy `.env.example` to `.env` and fill in all required variables. The app validates env vars at startup with Zod and fails fast if anything is missing or invalid.

## Important Notes
- `hashconnect` v3 is deprecated but used because it supports 1-click HashPack pairing.
- `dist/` and `data/` are generated at build/runtime and are gitignored.
- The esm.sh proxy in `src/index.ts` caches dependencies for 24 hours.
