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

For testing from another phone on the same Wi-Fi, use the computer's IPv4 address from `ipconfig` in both web apps' `.env.local` files:

```dotenv
# apps/admin/.env.local
NEXT_PUBLIC_API_URL="http://<computer-LAN-IP>:3001/api"
NEXT_PUBLIC_BACKOFFICE_URL="http://<computer-LAN-IP>:3002"
```

```dotenv
# apps/backoffice/.env.local
NEXT_PUBLIC_API_URL="http://<computer-LAN-IP>:3001/api"
```

In the root `.env`, allow both localhost and the phone-facing app origins. The API accepts comma-separated origins:

```dotenv
ADMIN_WEB_ORIGIN="http://localhost:3000,http://<computer-LAN-IP>:3000"
BACKOFFICE_WEB_ORIGIN="http://localhost:3002,http://<computer-LAN-IP>:3002"
```

Restart the API and both web apps after changing these values. On the phone, open `http://<computer-LAN-IP>:3000` for customers/kitchens/riders or `http://<computer-LAN-IP>:3002` for Admin/Staff. `localhost` on the phone refers to the phone itself. The phone must be on the same Wi-Fi, and Windows Firewall must allow TCP ports 3000–3002 on the private network. Browser geolocation requires HTTPS (or localhost); on an HTTP LAN preview, riders must use a secure URL for GPS access.
