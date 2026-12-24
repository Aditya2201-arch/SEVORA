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

## Kitchen endpoints

- `GET /api/kitchens/me`
- `POST /api/kitchens/profile`
- `PATCH /api/kitchens/availability`
- `PATCH /api/kitchens/pause`
- `PATCH /api/kitchens/operating-hours`
- `PATCH /api/kitchens/reminders`
- `POST /api/kitchens/documents`
- `POST /api/kitchens/dishes`
- `PATCH /api/kitchens/dishes/:dishId`
- `PATCH /api/kitchens/dishes/:dishId/availability`
- `DELETE /api/kitchens/dishes/:dishId`
- `POST /api/kitchens/dishes/:dishId/customisations`
- `GET /api/kitchens/earnings/summary`
- `PATCH /api/kitchens/admin/documents/:documentId/verify`
- `PATCH /api/kitchens/admin/documents/:documentId/reject`

Kitchen profile and menu endpoints require an active `KITCHEN` role. Document verification endpoints require an active `ADMIN` role.

Switching from the kitchen role to another active role marks the owner's kitchen offline. Role-protected endpoints also verify that the role in the access token still matches the user's current active role. Customer catalog queries exclude the customer's own kitchen, and standard, scheduled, and group order creation reject orders targeting it.

## Customer and order endpoints

- `GET /api/catalog/dishes`
- `GET /api/catalog/kitchens/:kitchenId/dishes`
- `GET /api/customers/addresses`
- `POST /api/customers/addresses`
- `POST /api/orders`
- `GET /api/orders/mine`
- `POST /api/orders/:orderId/test-payment`
- `GET /api/orders/kitchen`
- `PATCH /api/orders/:orderId/accept`
- `PATCH /api/orders/:orderId/reject`

All customer prices and totals are recomputed from server-side paise values. The test payment endpoint confirms a payment without an external gateway.
