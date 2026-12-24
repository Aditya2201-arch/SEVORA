# SEVORA

SEVORA is a hyperlocal homemade-food marketplace for Srinagar Garhwal, Uttarakhand.

> Ab ghar ki yaad nahi, ghar ka khaana.

## Repository structure

- `apps/api`: NestJS REST API
- `apps/admin`: Next.js operations dashboard
- `apps/mobile`: Flutter mobile application
- `docs`: architecture, database and setup documentation

## Phase 1 setup

Prerequisites:

- Node.js 24 or newer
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

Run the admin dashboard:

```powershell
pnpm --filter @sevora/admin dev
```

## Interactive MVP

The web MVP supports role switching and interactive customer, kitchen, rider, and admin views.
Start it with:

```powershell
pnpm --filter @sevora/admin dev
```

Open `http://localhost:3000`.

The Flutter source for the one-app mobile experience is in `apps/mobile`. Install the Flutter SDK, then run:

```powershell
cd apps/mobile
flutter pub get
flutter run
```

See [docs/setup/app-walkthrough.md](./docs/setup/app-walkthrough.md) for the first-launch walkthrough, sample credentials, role approvals, and setup details.
