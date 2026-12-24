# SEVORA App Walkthrough

## 1. Start the local app

Requirements: Node.js 20+, pnpm 12+, and PostgreSQL 16 (locally installed or through Docker). Flutter 3.4+ is only needed for native mobile builds.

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

```powershell
pnpm --filter @sevora/backoffice dev
```

Open `http://localhost:3000` for customers and kitchens, or `http://localhost:3002` for the separate company workspace. To explore the clickable sample without a database, choose **Explore interactive preview without signing in**; preview actions do not persist orders.

## 2. First launch and phone sign-in

1. Enter an Indian mobile number and request a code.
2. In development mode, the OTP response displays the test code `123456`; this is not an SMS.
3. Verify the OTP.
4. On first sign-in, choose Customer, Home Kitchen, Delivery Partner, or any combination, and optionally enter a display name.
5. Customer access is active immediately. Kitchen and rider roles remain pending until an administrator approves them.

The seeded local Admin account is `+919999999000`; the seeded sample customer is `+919999999002`. Development OTP is `123456`. These are fake local-only accounts. To make your own phone an Admin, add it to `SEVORA_ADMIN_PHONES` in the root `.env` and restart the API before signing in. Admin is never selectable during public registration.

For production SMS delivery, configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` for the API. Without these provider credentials, only the development OTP flow is available.

## 3. Customer experience

- Browse available meals and see kitchen, price, remaining portions, and preparation mode.
- Choose from four 2-by-2 cards: available meals, scheduled order, custom meal, and Duo/Group order.
- Add a delivery address, add a dish to the cart, open Cart, choose or add the address, then confirm the order. The current local checkout uses test payment and does not charge money. If you started in preview, **Sign in to checkout** opens phone sign-in without clearing the cart.
- Standard orders use server-calculated paise pricing. Test payment confirms an order without charging money.
- The signed-in customer's own kitchen is excluded from discovery and cannot receive their orders.

The signed-in web app loads its catalog and saved addresses from the API and refreshes available dishes every 15 seconds. The customer search combines actual SEVORA kitchen menus with a curated set of dish ideas spanning Indian regions and other cuisines; any unlisted dish can still be typed and sent as a custom request. No finite catalog can guarantee every dish from every cuisine, and a catalog idea is not an orderable menu item until a kitchen lists it.

Scheduled orders use test payment. For a group order, create an invite, share its link, and have each signed-in customer choose dishes from that kitchen. The organizer checks out once and pays the combined bill with test payment. All group participants must use a Customer account; the organizer's delivery address is used.

## 4. Home Kitchen experience

After the kitchen role is approved in the company workspace, the kitchen owner can open the Kitchen workspace to:

- Create a kitchen profile if one does not exist yet; new profiles start offline.
- Add dishes, prices, portions, and preparation times to the menu.
- Enter dishes by name, including dishes that are not in the reference suggestions.
- Change availability or pause incoming orders.
- Accept or reject paid orders and review earnings summaries.

Switching out of Kitchen mode marks the kitchen offline. Returning to Kitchen mode does not turn it back on; switch availability on explicitly. Customers see the kitchen's active, stocked menu items after the next catalog refresh.

## 5. Delivery Partner experience

After rider-role approval, the Rider workspace provides availability and delivery steps. Switching from Rider to Customer, Home Kitchen, or Settings persists the rider as offline; turn availability on explicitly when returning to Rider. The API supports assigned-order pickup and delivery OTP confirmation. Live GPS updates and production dispatch selection need a configured maps provider and are not enabled in the sample preview.

## 6. Settings and company workspace

- Settings replaces the Admin item in ordinary user navigation.
- On narrow screens, the visible navigation roles share the bottom bar evenly.
- Users can view/manage role requests, language preference, notification preferences, and sign out.
- Admin is not selectable during public registration; your configured Admin account can open the backoffice link from Settings.
- Company workspace: run `pnpm --filter @sevora/backoffice dev` and open `http://localhost:3002`. `/admin` in the customer app redirects to this separate internal app.
- The configured Admin can approve kitchen/rider applications and grant Staff access to a user who has signed in once. Staff can view the operational overview; Admin-only controls remain restricted server-side.

## 7. API and device setup

- The API runs at `http://localhost:3001/api` by default. Each Next app can override it with `NEXT_PUBLIC_API_URL` in its own `.env.local` file; copy the matching `.env.example`.
- A phone or friend cannot use `localhost` to reach your computer. For same-Wi-Fi testing, start the web app with `--hostname 0.0.0.0`, set `NEXT_PUBLIC_API_URL` to your computer's LAN IP, and set `ADMIN_WEB_ORIGIN` to the exact web origin. For use over the internet, deploy the API and apps to reachable HTTPS URLs and use a hosted PostgreSQL database.
- Sign in with an Indian phone number. In development, request OTP and enter `123456` from the on-screen development notice. Production sends SMS through the configured Twilio credentials; no SMS provider credentials are included in this repository.

## 8. Native Flutter app

The Flutter source is in `apps/mobile`. After installing Flutter:

```powershell
cd apps/mobile
flutter pub get
flutter run
```

For an Android emulator with the local API, configure its API base as `http://10.0.2.2:3001/api`. For a physical device, use the development machine's LAN address. Native SDK build/run validation requires Flutter and a configured emulator/device.
