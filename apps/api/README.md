# SEVORA API

## Setup

1. Copy `../../.env.example` to `.env` and configure it.
2. Run `docker compose up postgres -d` from the repository root.
3. Run `pnpm install`.
4. Run `pnpm --filter @sevora/api db:generate`.
5. Run `pnpm --filter @sevora/api db:migrate`.
6. Run `pnpm --filter @sevora/api dev`.

Health check: `GET http://localhost:3001/api/health`

## Authentication endpoints

- `POST /api/auth/otp/request`
- `POST /api/auth/otp/verify`
- `POST /api/auth/refresh`
- `GET /api/roles/me`
- `POST /api/roles/initial`
- `POST /api/roles/add`
- `POST /api/roles/switch`
- `GET /api/roles/admin/requests`
- `PATCH /api/roles/admin/:roleId/approve`
- `PATCH /api/roles/admin/:roleId/reject`

In test/development mode, OTP request returns `testOtp: "123456"`. It is never returned in production.
