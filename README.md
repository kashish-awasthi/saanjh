# Saanjh: a full-stack fashion e-commerce store

A complete online store for an Indian clothing brand, built from scratch with
**Next.js 16 (React 19, TypeScript, Tailwind)**, **Node.js + Express 5** and **MongoDB**.
Customers browse, filter, pay and track orders; the owner runs everything from an admin panel.

Payments (Razorpay), shipping (Shiprocket), email, SMS and WhatsApp are real integrations.
Each one runs in a built-in **test mode** until its API keys are added, so the whole store
works on a laptop with no accounts.

## Features

**Storefront**
- Home, category and search pages rendered on the server and cached (fast, SEO friendly)
- Search plus filters for category, size, colour, price and stock, all kept in the URL; sorting and pagination
- Product pages with colour and size variants, live stock, a pincode delivery estimate, and JSON-LD product data for Google
- Cart and wishlist saved to the account (they follow the customer across devices)
- Checkout with saved addresses, coupons, Razorpay or cash on delivery, and a GST breakdown
- Order page with a progress bar, courier tracking timeline, cancel button and GST invoice PDF
- Account page: profile, up to 5 addresses, WhatsApp opt-in, password change (logs out other devices)
- `sitemap.xml`, `robots.txt`, per-page titles, descriptions and Open Graph tags

**Admin panel** (`/admin`)
- Dashboard: revenue, orders, average order value, a revenue-per-day chart, top products, sales by category, low stock, integration status
- Orders: filter, search, move through *confirmed → packed → shipped → delivered*; shipping creates the courier shipment and AWB
- Products: create and edit with photo upload and a size × colour variant generator
- Inventory: stock per SKU with inline editing, plus a daily low-stock email
- Coupons (percent or flat, minimum order, cap, expiry, total and per-customer limits), customers (block or unblock), categories
- Notifications log of every email, SMS and WhatsApp message sent

**Backend**
- REST API with Zod validation on every input and one consistent JSON error format
- JWT in an **httpOnly cookie**, bcrypt password hashing, role-based access (customer / admin), rate limiting, Helmet security headers
- Cron jobs: cancel unpaid orders after 30 minutes and release their stock; daily low-stock report
- 18 automated API tests (Node test runner + Supertest) against a real MongoDB database

## Engineering decisions worth talking about

| Problem | What the code does | Where |
|---|---|---|
| Two people buy the last piece at the same moment | Stock is decremented with one atomic update that only matches if `stock >= qty`. Exactly one wins; the order that fails puts back anything it already reserved. A test fires 4 parallel orders at 1 unit and expects `[201, 409, 409, 409]`. | `server/src/services/stock.js` |
| A coupon limited to 100 uses gets used 101 times | `usedCount` is incremented with a conditional atomic update (`usedCount < usageLimit`), tested with simultaneous orders | `server/src/services/orders.js` |
| A customer edits the price in the browser | The browser sends only product ids, SKUs and quantities. Every price, discount, shipping fee and GST amount is calculated on the server, by the same function for the cart, the checkout preview and the final order. | `server/src/services/pricing.js` |
| Fake "payment successful" requests | The order is marked paid only when the HMAC-SHA256 signature from Razorpay matches, checked with a timing-safe comparison. The webhook is a backup if the browser closes. Marking an order paid is idempotent. | `server/src/services/payments.js` |
| Payment arrives after the order expired | The late payment is detected and refunded automatically | `markPaid` in `orders.js` |
| Double-clicking "Cancel" returns stock twice | The order is "claimed" atomically (`stockReleased: false → true`) before stock is returned | `cancelOrder` in `orders.js` |
| Stolen session tokens | httpOnly + SameSite cookie (JavaScript can't read it); a `tokenVersion` on the user invalidates old tokens on password change or when an admin blocks a customer | `server/src/middleware/auth.js` |
| Fast pages that Google can index | Catalogue data uses Next.js `"use cache"` with `cacheLife` (ISR). All products are prerendered at build time (SSG via `generateStaticParams`); new ones render on first visit. Admin edits call a Server Action that runs `updateTag("catalog")` so changes show at once. | `web/src/lib/server-api.ts`, `web/src/app/admin/actions.ts` |
| CORS and cookie problems between front end and API | The browser only talks to its own origin: Next.js rewrites `/api/*` to Express locally, and Nginx does the same in production | `web/next.config.ts`, `deploy/nginx.conf` |
| Invoice numbers with gaps (GST invoices should be sequential) | Invoice numbers come from an atomic counter and are assigned only after payment is confirmed | `server/src/models/Misc.js` |

## Run it locally

Needs Node.js 22+ and MongoDB running on `localhost:27017`.

```bash
# API
cd server
npm install
npm run seed        # 24 products, 6 categories, coupons, demo users and a month of sample orders
npm run dev         # http://localhost:4000

# Storefront (second terminal)
cd web
npm install
npm run dev         # http://localhost:3000
```

**Demo logins** (created by the seed script, see `server/src/seed.js`):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@saanjh.test` | `SaanjhAdmin#2026` |
| Customer | `priya@saanjh.test` | `SaanjhDemo#2026` |

Coupons to try: `WELCOME10` (10% off over ₹999, max ₹300), `FLAT250` (₹250 off over ₹2,499), `FESTIVE20`, `MONSOON15` (expired).

In test mode the "Pay" button opens a test payment screen with **Pay successfully** and **Simulate a failed payment**.
The server still checks a signed payment exactly as it would a real Razorpay one.

## Tests

```bash
cd server && npm test      # uses a separate saanjh_test database
```

## Deploying

See [deploy/DEPLOY.md](deploy/DEPLOY.md) for a full guide to a VPS:
Ubuntu, UFW firewall, PM2, Nginx reverse proxy, Let's Encrypt SSL, DNS and subdomains, nightly `mongodump` backups, monitoring, and switching each integration to live keys.

## Project structure

```
server/                Express API
  src/models/          Mongoose schemas: User (cart, wishlist, addresses), Product (variants), Order, Coupon …
  src/routes/          auth, catalog, cart + wishlist, orders, admin, webhooks
  src/services/        pricing, stock, orders (lifecycle), payments, shipping, notify, invoice
  src/jobs.js          cron jobs
  test/                API tests
web/                   Next.js App Router storefront + admin
  src/app/(store)/     shop pages (home, shop, product, cart, checkout, orders, account …)
  src/app/admin/       admin panel
  src/components/      shared UI
  src/lib/             API clients, payment window, types
deploy/                nginx.conf, PM2 config, backup script, DEPLOY.md
```

## Limits (honest list)

- Product images: the demo uses drawn illustrations in each product's colour; real photos can be uploaded from the admin panel.
- WhatsApp: Meta only allows free-text messages inside a 24-hour chat window; a live store needs approved message templates.
- No returns or exchange workflow beyond marking an order as returned; no customer reviews yet.
- The GSTIN and store address in the demo are placeholders.
