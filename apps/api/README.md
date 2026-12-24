# SEVORA API

## Setup

1. Copy `../../.env.example` to `.env` and configure it.
2. Run `docker compose up postgres -d` from the repository root.
3. Run `pnpm install`.
4. Run `pnpm --filter @sevora/api db:generate`.
5. Run `pnpm --filter @sevora/api db:migrate`.
6. Run `pnpm --filter @sevora/api dev`.

Health check: `GET http://localhost:3001/api/health`
