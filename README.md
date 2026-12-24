# SEVORA

SEVORA is a hyperlocal homemade-food marketplace for Srinagar Garhwal, Uttarakhand.

> Ab ghar ki yaad nahi, ghar ka khaana.

## Repository structure

- `apps/api`: NestJS REST API
- `apps/admin`: Next.js customer and kitchen app
- `apps/backoffice`: separate Next.js company Admin and Staff workspace
- `apps/mobile`: Flutter mobile application
- `docs`: architecture, database and setup documentation

## Phase 1 setup

Prerequisites:

- Node.js 20 or newer
- pnpm
- Docker Desktop or PostgreSQL 16
- Flutter SDK for mobile development

Install dependencies:

```powershell
pnpm install
```

Start PostgreSQL:

```powershell
docker compose up postgres -d
```

Prepare the database:

```powershell
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

Run the API:

```powershell
pnpm --filter @sevora/api dev
```

Run the customer and kitchen app:

```powershell
pnpm --filter @sevora/admin dev
```

Run the internal company workspace in another terminal:

```powershell
pnpm --filter @sevora/backoffice dev
```

Open `http://localhost:3000` for customers and kitchens, and `http://localhost:3002` for Admin and Staff. In development, phone OTP is `123456`. Add your phone to `SEVORA_ADMIN_PHONES` in `.env` to bootstrap your Admin account; Admin is not selectable in public onboarding.

The customer app supports cart checkout with test payment, scheduled/custom meal requests, searchable cuisine suggestions, and organizer-paid group invites. Kitchen dishes are loaded from the API and refresh in the customer catalog while the customer app is open.

The Flutter source for the one-app mobile experience is in `apps/mobile`. Install the Flutter SDK, then run:

```powershell
cd apps/mobile
flutter pub get
flutter run
```

See [docs/setup/app-walkthrough.md](./docs/setup/app-walkthrough.md) for the first-launch walkthrough, local sample accounts, role approvals, LAN access, OTP setup, and API configuration.
