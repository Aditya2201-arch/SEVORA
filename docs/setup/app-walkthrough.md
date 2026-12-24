# SEVORA App Walkthrough

## 1. Start the local app

Requirements: Node.js 24+, pnpm 12+, Docker Desktop with PostgreSQL 16, and Flutter 3.4+ for native mobile builds.

From the repository root:

```powershell
Copy-Item .env.example .env
pnpm install
docker compose up postgres -d
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

In separate terminals, start the API and web interface:

```powershell
pnpm --filter @sevora/api dev
```

```powershell
pnpm --filter @sevora/admin dev
```

Open `http://localhost:3000`. To explore the clickable sample without a database, choose **Explore interactive preview without signing in**; sample actions in this preview are demonstrations and do not persist orders.

## 2. First launch and phone sign-in

1. Enter an Indian mobile number and request a code.
2. In development mode, the OTP response displays the test code `123456`.
3. Verify the OTP.
4. On first sign-in, choose Customer, Home Kitchen, Delivery Partner, or any combination, and optionally enter a display name.
5. Customer access is active immediately. Kitchen and rider roles remain pending until an administrator approves them.

The admin sample account created by the seed script uses `+919999999000`; development OTP is `123456`. This is fake seed data for local development only.

## 3. Customer experience

- Browse available meals and see kitchen, price, remaining portions, and preparation mode.
- Choose from four 2-by-2 cards: available meals, scheduled order, custom meal, and Duo/Group order.
- Add a delivery address under the account before placing a real order.
- Standard orders use server-calculated paise pricing. Test payment confirms an order without charging money.
- The signed-in customer's own kitchen is excluded from discovery and cannot receive their orders.

The signed-in web app loads its catalog and saved addresses from the API and supports standard checkout with test payment. The no-sign-in preview uses sample meals; scheduled, custom-meal, and group-order cards currently demonstrate their forms without submitting to the API.

## 4. Home Kitchen experience

After kitchen-role approval, open the Kitchen workspace to:

- Create a kitchen profile if one does not exist yet; new profiles start offline.
- Add dishes, prices, portions, and preparation times to the menu.
- Change availability or pause incoming orders.
- Accept or reject paid orders and review earnings summaries.

Switching out of Kitchen mode marks the kitchen offline. Returning to Kitchen mode does not turn it back on; switch availability on explicitly.

## 5. Delivery Partner experience

After rider-role approval, the Rider workspace provides availability and delivery steps. Switching from Rider to Customer, Home Kitchen, or Settings persists the rider as offline; turn availability on explicitly when returning to Rider. The API supports assigned-order pickup and delivery OTP confirmation. Live GPS updates and production dispatch selection need a configured maps provider and are not enabled in the sample preview.

## 6. Settings and admin access

- Settings replaces the Admin item in ordinary user navigation.
- On narrow screens, the visible navigation roles share the bottom bar evenly.
- Users can view/manage role requests, language preference, notification preferences, and sign out.
- Admin is not selectable during registration.
- Staff use `http://localhost:3000/admin`, verify by phone OTP, and must have an active ADMIN role. The API checks the role on every administrative endpoint.
- The current staff workspace provides the kitchen/rider approval queue; other admin operations are not yet wired to this web page.

## 7. Native Flutter app

The Flutter source is in `apps/mobile`. After installing Flutter:

```powershell
cd apps/mobile
flutter pub get
flutter run
```

For an Android emulator with the local API, configure its API base as `http://10.0.2.2:3001/api`. For a physical device, use the development machine's LAN address. Native SDK build/run validation requires Flutter and a configured emulator/device.
