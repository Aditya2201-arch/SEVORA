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
- `PATCH /api/kitchens/location`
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
- `GET /api/orders/:orderId/tracking`
- `POST /api/orders/:orderId/delivery-code`
- `POST /api/orders/:orderId/test-payment`
- `GET /api/orders/kitchen`
- `PATCH /api/orders/:orderId/accept`
- `PATCH /api/orders/:orderId/reject`

Standard checkout uses the menu's listed dish prices and straight-line distance between the kitchen and delivery pins: Rs 15 through 3 km, Rs 25 over 3 km through 5 km, and Rs 40 over 5 km through 8 km. Orders beyond 8 km are rejected. The bill also includes a Rs 1 platform fee and a 2% payment fee on food plus delivery. Kitchen and delivery coordinates are required for radius pricing.

Customer order-history and tracking endpoints are scoped to the signed-in customer. Rider contact and live location are returned only for that customer's active assigned delivery. The delivery-code endpoint issues a fresh code and stores only its hash; previously issued codes are invalidated. The test payment endpoint confirms payment without an external gateway.
