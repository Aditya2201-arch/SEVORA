# Local Development

Prerequisites:

- Node.js 20 or newer
- pnpm
- Docker Desktop or an available PostgreSQL 16 instance
- Flutter SDK for mobile work

Start PostgreSQL (use the bundled Docker Compose service or an existing PostgreSQL 16 instance):

```powershell
docker compose up postgres -d
```

Install dependencies:

```powershell
pnpm install
```

Generate the Prisma client and run migrations:

```powershell
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

Configure the admin phone allowlist in the root `.env` before the owner's first sign-in:

```dotenv
SEVORA_ADMIN_PHONES="+91your-number"
```

In development, OTP sign-in uses `123456` and displays it in the app; no SMS is sent. Production SMS delivery uses Twilio when `NODE_ENV=production`; set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` in the API environment.

Copy the web API settings into each Next app:

```powershell
Copy-Item apps/admin/.env.example apps/admin/.env.local
Copy-Item apps/backoffice/.env.example apps/backoffice/.env.local
```

Run the API and web apps in separate terminals:

```powershell
pnpm --filter @sevora/api dev
```

```powershell
pnpm --filter @sevora/admin dev
```

```powershell
pnpm --filter @sevora/backoffice dev
```

Customer/kitchen app: `http://localhost:3000`. Internal admin/staff app: `http://localhost:3002`.

For a friend using the same Wi-Fi, set `NEXT_PUBLIC_API_URL` in the web app's `.env.local` to `http://<your-computer-LAN-IP>:3001/api`, start Next with `--hostname 0.0.0.0`, and set the API's `ADMIN_WEB_ORIGIN` to the exact browser origin (including port). `localhost` only works on the computer running the API.
