# SEVORA Customer and Kitchen App

## Setup

1. Run `pnpm install` from the repository root.
2. Copy `.env.example` to `.env.local` if the API is not at `http://localhost:3001/api`.
3. Run `pnpm --filter @sevora/admin dev`.
4. Open `http://localhost:3000`.

The app starts with phone OTP onboarding. Use **Explore interactive preview without signing in** to view sample meals without an API. Real cart checkout needs the API and PostgreSQL running. In development, the OTP is `123456` and is shown on screen.

Company administration is a separate app: run `pnpm --filter @sevora/backoffice dev` and open `http://localhost:3002`. `/admin` redirects there. Only configured Admin or granted Staff accounts can sign in.
