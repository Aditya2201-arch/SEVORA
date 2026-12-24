# Local Development

Prerequisites:

- Node.js 20 or newer
- pnpm
- Docker Desktop or an available PostgreSQL 16 instance
- Flutter SDK for mobile work

Start PostgreSQL:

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

Run the API:

```powershell
pnpm --filter @sevora/api dev
```
