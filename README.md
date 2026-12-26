# ApnaBuzz — Smart Dine-In Ordering System

**Har Thali Mein Buzz** · Shop No. 6, Home Science College Rd, near Royal Fitness, Napier Town, Jabalpur 482002
Phone: +91 86027 70494

A complete web app for ApnaBuzz: customers scan the table QR (or tap an NFC card), order from their phone, get a daily token number, and the cafe gets a live admin panel with orders, tables, menu editor, offers, reservations and WhatsApp updates.

---

## 1. What is inside (feature list)

| # | Feature | Where |
|---|---------|-------|
| 1 | QR scan / NFC tap → table number auto-select → order placed | Customer page `/t/T05` |
| 2 | Order reaches admin panel with customer name, phone, items and table number — live, no refresh | Admin → Orders |
| 3 | Table reservation: customer books, admin confirms with table assignment (double-booking blocked) | Customer page "Table reserve karein" · Admin → Reservations |
| 4 | Dynamic QR per table: add a table → its URL + QR appear immediately. Same URL pattern for every table: `/t/<TABLE-CODE>` | Admin → Tables & QR |
| 5 | Menu card editor: price, name, description, category, stock, Bestseller badge. Price changes go live instantly | Admin → Menu |
| 6 | Offers for customers: badge, title, description, coupon code. Show on landing + table menu | Admin → Offers |
| 7 | Daily token number: every order gets #1, #2, #3… per day (IST). Resets at midnight, orders of each day keep their own token | Automatic |
| 8 | ApnaBuzz logo + amber/orange/magenta theme on every page | Everywhere |
| 9 | "Baloo 2" display font, 3D-style neon hero with floating food tiles, fully responsive (mobile first) | Customer + Admin |
| 10 | Scroll animations (fade + slide on scroll) and cart animations (+1 pop, bouncy cart bar, sliding cart drawer) | Customer page |
| 11 | WhatsApp message option in admin: sends the current status to the customer's number. With Cloud API it auto-sends the "Ready" template; without it, opens WhatsApp with a ready message | Admin → Orders |
| 12 | Full source + pre-built client + one-click start | This ZIP |

Extra: veg filter, dish search, order tracking page with live timeline, orders history, table stats, kitchen-safe status flow, idempotent order submit (no duplicate orders on double tap).

---

## 2. Run it on your computer (Windows)

### Fast way
1. Install **Node.js 20 or newer** (https://nodejs.org).
2. Extract this ZIP.
3. Double-click **`start.bat`**.
4. Browser opens **http://localhost:5000**.
5. Admin panel: **http://localhost:5000/admin** — login `owner@apnabuzz.cafe` / `ApnaBuzz@123`.

The first start creates `server/data/db.json` with the ApnaBuzz cafe, 10 tables, 27 dishes and 3 offers.
No database install is needed. Data is saved in a simple JSON file.

### Manual way (same result)
```bash
cd apnabuzz
npm run setup     # installs server + client packages (first time only)
npm run build     # builds the customer + admin pages into client/dist (already built in this ZIP)
npm start         # starts the app on http://localhost:5000
```

### MongoDB setup
All application data is stored in MongoDB. The browser's `localStorage` only stores the admin token and customer UI details.

1. Install and run MongoDB Community Server locally on Windows.
2. Copy `server/.env.example` to `server/.env` and keep:
   ```text
   MONGODB_URI=mongodb://127.0.0.1:27017
   MONGODB_DB=apnabuzz
   ```
3. Start the app:
   ```bash
   npm start
   ```

On the first MongoDB start, the server automatically migrates existing `server/data/db.json` data into MongoDB. Future changes are saved to MongoDB. For a hosted database, replace `MONGODB_URI` with the provider connection string.

### Vercel services deployment
The repository includes `vercel.json` for two Vercel services:

- `client`: Vite frontend, public at `/`
- `server`: Express API, public through `/api/*` and `/socket.io/*`

Configure these variables on the `server` service in Vercel:

```text
MONGODB_URI=<MongoDB Atlas or hosted MongoDB connection string>
MONGODB_DB=apnabuzz
JWT_SECRET=<long random secret>
ADMIN_EMAIL=<admin email>
ADMIN_PASSWORD=<admin password>
```

Do not set `MONGODB_URI` to `mongodb://127.0.0.1:27017` on Vercel; that address refers to the Vercel runtime, not your computer.

### Developer mode (live reload)
```bash
npm run dev:server     # API on :5000
npm run dev:client     # Vite on http://localhost:5173 (proxies /api + /socket.io to :5000)
```
In dev mode open `http://localhost:5173`.

> Port 5000 busy? Change `PORT=5000` in `server/.env`, or run `PORT=5005 npm start`.

---

## 3. Test the customer flow without a printed QR

| Page | URL |
|------|-----|
| Landing page | `http://localhost:5000/` |
| Table 1 menu (same as its QR) | `http://localhost:5000/t/T01` |
| Old-style link (still works) | `http://localhost:5000/menu?table=T01` |
| Admin login | `http://localhost:5000/login` |

Every table has its own URL: **`/t/T01`, `/t/T02`, … `/t/T10`**. When you add a table (Admin → Tables & QR) the app gives you its URL and QR right away.

**NFC card:** write the same table URL (e.g. `https://your-domain.com/t/T05`) on the NFC tag/card. Tap = open URL = table 5. QR scan and NFC tap both open the same page, so one URL pattern works for all tables.

---

## 4. Admin panel guide

| Tab | What you can do |
|-----|-----------------|
| **Orders** | Live order cards: token #, table, customer name + phone (tap to call), items, note, total. Buttons: Accept / Start preparing / Mark Ready / Complete / Reject / Cancel. Green **WhatsApp** button sends the current status to the customer. Filter: Aaj ke orders / Sab orders / status. |
| **Tables & QR** | Add table (name, seats, optional code), see URL + QR instantly, Copy URL, Download QR PNG, test open, edit, disable, delete. |
| **Menu** | Add/edit/delete categories and dishes. Inline price box: type new price → Save → customer menu updates at once. Toggle In stock / Bestseller badge. |
| **Offers** | Add/edit/delete offers, set badge, coupon code, show/hide. Live offers appear at the top of the customer page. |
| **Reservations** | See booking requests, choose a table, Confirm, Mark seated, Cancel, delete. WhatsApp button opens a confirmation message to the guest. |

**Daily token:** token numbers start from #1 every day at midnight (Indian time). The admin "Aaj ke orders" view shows today only; old orders stay in "Sab orders" with their old tokens.

---

## 5. WhatsApp messages (requirement 11)

Two modes. Both work from the **WhatsApp** button on each order card.

### Mode A — default, zero setup (wa.me link)
Click the WhatsApp button → WhatsApp opens in a new tab with the customer's number and a ready message, e.g.
> Hi Rohit, your ApnaBuzz order Token #2 (Table 3) is READY! Please collect it at the counter.

Staff presses Send. Works with the cafe's normal WhatsApp. Message depends on the button label (Naya / Accepted / Ban raha hai / Ready / Complete).

### Mode B — automatic sending (Meta WhatsApp Cloud API)
When the order becomes **Ready**, the server sends the approved template automatically to opted-in customers. Setup:

1. Create a WhatsApp Business app at Meta for Developers and add the cafe's business phone number.
2. Get a permanent access token and Phone Number ID.
3. Create + get approval for a **utility** template named `order_ready_notification` with 3 body placeholders in this order: customer name, token, table. Example: `Hi {{1}}, your order {{2}} for {{3}} is ready. Please collect it from the counter.`
4. Fill these values in `server/.env` and restart:

```
WHATSAPP_ACCESS_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_READY_TEMPLATE=order_ready_notification
WHATSAPP_TEMPLATE_LANGUAGE=en
WHATSAPP_API_VERSION=v22.0
```

If Cloud API fails for any reason, the button falls back to the Mode A link, so the cafe can still message the customer. Meta charges and template approval are handled by Meta, not by this app.

---

## 6. Put it live (hosting)

Use any Node.js host (Hostinger VPS, Contabo, DigitalOcean, Railway, Render, etc.).

1. Upload the folder (or run `git`). Run `npm run setup` once on the server if `node_modules` is not included.
2. Build is already included in `client/dist`. Rebuild after changes: `npm run build`.
3. Create `server/.env` from `server/.env.example` and change:
   - `JWT_SECRET` → long random string
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` → cafe's real login (applied on first start / after `npm run seed`)
   - `PUBLIC_URL=https://your-domain.com` → this domain is written into QR codes
4. Start with `npm start` behind HTTPS (Nginx / Caddy reverse proxy). Keep port 5000 internal.
5. QR codes from Admin → Tables & QR then contain `https://your-domain.com/t/T05`.

Checklist before real customers:
- [ ] HTTPS on, domain set in `PUBLIC_URL`
- [ ] Admin password changed (`ADMIN_PASSWORD` + `npm run seed` on a fresh DB, or change in `server/data/db.json` careful)
- [ ] Test one QR printed from Admin → Tables & QR on a phone
- [ ] Backup `server/data/db.json` daily (it is the whole database)
- [ ] Test one order end-to-end and one WhatsApp message

### Reset all data
```bash
npm run seed     # wipes db.json and re-creates ApnaBuzz cafe + stock menu + tables + offers
```
> Warning: `npm run seed` deletes all orders, reservations, custom menu and tables.

---

## 7. Folder structure

```
apnabuzz/
├─ start.bat                 Windows one-click start
├─ package.json              root scripts (setup, build, start, seed, dev)
├─ server/
│  ├─ .env.example           settings template (copy to .env)
│  ├─ src/server.js          Express + Socket.IO API, static hosting, QR generation
│  ├─ src/seed.js            ApnaBuzz cafe data: menu, tables, offers, admin user
│  ├─ src/store.js           JSON-file database + IST date key (daily token)
│  ├─ src/whatsapp.js        WhatsApp message builder, wa.me link, Cloud API template
│  └─ data/db.json           created on first start (your data — back it up)
└─ client/
   ├─ dist/                  pre-built app served by the server
   ├─ public/logo.png        ApnaBuzz logo
   └─ src/
      ├─ pages/Landing.jsx   landing page (hero, offers, how it works, reserve, visit)
      ├─ pages/Customer.jsx  table menu + cart + order tracking
      ├─ pages/Login.jsx     admin login
      ├─ pages/Admin.jsx     admin shell
      ├─ pages/admin/*.jsx   Orders, Tables & QR, Menu, Offers, Reservations
      ├─ components/*.jsx    Logo, Reveal (scroll animation), OffersStrip, ReserveForm
      ├─ api.js              axios + socket helpers
      └─ style.css           full ApnaBuzz theme (dark + amber + magenta, 3D, responsive)
```

---

## 8. Notes & limits

- Storage is a JSON file — perfect for one cafe with one server. Do not run two server copies on the same file.
- Payment is "pay at counter". No online payment gateway is connected.
- Admin panel is protected by login (JWT, 12 hours). No staff roles yet; keep the login with the owner.
- The customer page loads Google Fonts; without internet it falls back to system fonts.
- Order status flow is fixed: Naya → Accepted → Ban raha hai → Ready → Complete (or Reject/Cancel where allowed).
