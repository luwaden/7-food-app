# 7 Foods Simple

A small food-ordering backend for learning, built so **every file can be written and explained line by line**, and **every feature can be taught on its own**.

**Stack:** Node.js · Express 5 · TypeScript · MongoDB (Mongoose) · zod · JWT access + refresh tokens · (optional) Redis · Paystack payments · multer + Cloudinary pictures · Groq + Gemini AI

**Everything that talks to the outside world has a free fake for the classroom:** no Paystack key = a fake payment gateway that behaves like Paystack; no Cloudinary settings = pictures saved in `./uploads`; no AI keys = a fake AI. Put a key in `.env` and the real service is used. The code that handles money, files and AI answers is the same for both.

About 2,500 lines in 70 small files (the longest is `payment.service.ts`, 182 lines, taught in four parts). Classes for repositories, services and controllers, but **no container file**: each feature wires itself in its own routes file.

## Structure

```
src/
  app.ts  server.ts
  config/      env.ts (zod-checked settings)  database.ts
  shared/      AppError  errorHandler  validate  BaseRepository  money
  features/
    auth/        Day 2-3   register, login, refresh (rotation), logout, me, authenticate, authorize
    catalogue/   Day 4     categories (admin) + products (sellers own theirs), search, pages
    cart/        Day 5     add / change / remove, live prices
    orders/      Day 6-7   checkout from the cart, my orders, cancel, deliver, expire unpaid orders
    payments/    Day 7     real gateway flow: checkout link, signed webhook, verify, refund (Paystack or fake)
    extras/      Day 8     Redis rate limit + cache (switch off by leaving REDIS_URL empty)
    uploads/     Day 9     multer + Cloudinary (or local folder) for product pictures
    ai/          Day 10    Groq + Gemini: photo -> draft listing, description + tags, shopping assistant
```

Every feature folder has the same files: `model` -> `repository` -> `schemas` (zod) -> `service` -> `controller` -> `routes`.

```
Request -> routes -> validate -> authenticate -> controller -> service -> repository -> model -> MongoDB
```

Who may use whom: `auth` needs nothing. `uploads` needs nothing. `catalogue` needs `auth` (and `uploads` from Day 9). `cart` needs `auth` + `catalogue`. `orders` needs `auth` + `catalogue` + `cart`. `payments` needs `auth` + `orders`. `ai` needs `auth` + `catalogue` + `uploads`. Delete a feature's `app.use(...)` line and everything else still starts.

## Run it

```bash
docker compose up -d            # MongoDB and Redis
npm install
cp .env.example .env            # then set JWT_ACCESS_SECRET to any long text
npm run seed                    # demo data
npm run dev                     # http://localhost:4000/api/health
```

Demo accounts (password `Password123`): `admin@7foods.test`, `seller@7foods.test`, `customer@7foods.test`. Try requests from `api.http` (VS Code "REST Client").

| Command | What it does |
|---|---|
| `npm run dev` | start with auto-restart |
| `npm run typecheck` | check types |
| `npm run seed` | erase and refill demo data |
| `npm test` | 64 tests in 4 files (need MongoDB running; no outside service is ever called) |
| `npm run build && npm start` | production build |
| `node scripts/race.mjs` | demo: two buyers for one last item; a double click on Pay; webhook + verify at the same moment |

## Endpoints

| Feature | Endpoints |
|---|---|
| Auth | `POST /api/auth/register` `login` `refresh` `logout` · `GET /api/auth/me` |
| Categories | `GET /api/categories` · admin: `POST`, `DELETE /:id` |
| Products | `GET /api/products` (`?search=&category=&page=&limit=`) · `GET /:id` · seller/admin: `POST`, `PATCH /:id`, `DELETE /:id` |
| Pictures | seller/admin (owner): `POST /api/products/:id/images` (multipart, field `image`, max 5) · `DELETE /api/products/:id/images/:imageId` |
| Cart (customer) | `GET /api/cart` · `POST /items` · `PATCH /items/:productId` · `DELETE /items/:productId` · `DELETE /` |
| Orders | `POST /api/orders/checkout` · `GET /api/orders` (`?status=`) · `GET /:id` · `PATCH /:id/cancel` · admin: `PATCH /:id/deliver` |
| Payments | customer: `POST /api/payments` `{ orderId }` (returns the checkout link) · `GET /api/payments/verify/:reference` · customer/admin: `GET /api/payments` (admin: `?status=refund_due`) · admin: `POST /api/payments/:id/refund` · the gateway: `POST /api/payments/webhook` (signed) · dev only: `POST /api/payments/dev/simulate` |
| AI | seller/admin: `POST /api/ai/describe` · `POST /api/ai/listing-from-photo` (multipart) · customer: `POST /api/ai/assistant` |

Order statuses: `pending_payment` -> `paid` -> `delivered`, or `cancelled` / `expired`.
Payment statuses: `pending` -> `success`, `failed`, or `refund_due` -> `refunded`.

## The rules this project teaches

- **Money is a whole number.** Prices are whole naira; payment gateways count in kobo; conversion happens in one file (`shared/money.ts`).
- **We never see a card.** The customer pays on the gateway's page. The amount always comes from our order.
- **A webhook is checked twice:** its signature, then the gateway itself ("did this really happen, and how much?").
- **Every step is safe to repeat,** and the database refuses a second waiting or successful payment for one order.
- **A file is checked by its first bytes,** not by its name or its claimed type.
- **AI output is untrusted input.** It is validated with zod; invented ids and prices are thrown away.
- **Outside services fail:** timeouts, clean 502s, provider fallback, and a fake for every one of them.

## Checkpoints

`checkpoints/day-N/` holds the project exactly as it should look at the end of day N (`src` and `scripts`). If a student falls behind, copy it over their folder. `day-10` equals the finished project.

## Teaching material

See `COURSE/00-START-HERE.md`.
