# AI_CONTEXT.md - rules for any AI assistant working on 7 Foods Simple

Paste this at the start of a chat with your AI assistant. It is the briefing that stops the AI from inventing its own structure. **You are the engineer. The AI is a fast junior who has never seen this project.**

## The project
Node.js + Express 5 + TypeScript + MongoDB (Mongoose) + zod. Optional Redis. Features: auth (access + refresh tokens), catalogue (with pictures), cart, orders, payments (Paystack, or a fake gateway), uploads (multer + Cloudinary, or a local folder), AI helpers (Groq + Gemini, or a fake AI).

## The structure (never break this)
Each feature is a folder in `src/features/`. A request flows like this:

`routes -> (validate, authenticate, authorize) -> controller -> service -> repository -> model`

| File | A class that... | Must NOT |
|---|---|---|
| `*.routes.ts` | builds the feature (`new Repository()`, `new Service(...)`, `new Controller(...)`) and connects URLs to middleware + controller methods | contain logic |
| `*.schemas.ts` | zod rules for a request body | call the database |
| `*.controller.ts` | reads `req`, calls ONE service method, sends the response | contain business rules or database code |
| `*.service.ts` | holds the business rules; talks to repositories | touch `req` or `res`; write database queries |
| `*.repository.ts` | extends `BaseRepository`; the ONLY place with database queries | contain business rules |
| `*.model.ts` | the Mongoose schema and indexes | contain logic |

## Rules
- **No container file.** A feature wires itself in its own `*.routes.ts`. A feature may import only from its own folder, `shared/`, `config/`, and the features it needs: catalogue needs auth; cart needs auth + catalogue; orders need auth + catalogue + cart; payments need auth + orders; uploads need nothing; catalogue also uses uploads; ai needs auth + catalogue + uploads; extras need auth. Never the other way round.
- Throw `new AppError('message', status)` for expected problems. No `try/catch` in controllers (Express 5 catches async errors).
- Success shape: `{ success: true, data: ... }`.
- Every route that reads `req.body` has a zod schema and uses `validate(schema)`.
- Settings are read only from `config/env.ts` (`env.X`), never from `process.env` elsewhere.
- Prices always come from the database, never from the request. Stock is changed only with an atomic update.
- **Money is a whole number** (naira in our database, kobo for a gateway). Never a decimal. Convert only with `shared/money.ts`.
- **Outside services (payments, pictures, AI) sit behind a small interface with a free fake** (`PaymentGateway`, `ImageStorage`, `AiProvider`). The service knows only the interface. Empty key in `.env` = the fake. Every outside call has a timeout and failures become our own `AppError` (502), never the vendor's message.
- **A webhook is public but signed.** Check the signature on the RAW body, then ask the gateway what really happened and compare the amount. Every step must be safe to repeat; use "change status only if it is still X" updates.
- **Files:** `authenticate -> authorize -> multer -> real-image check -> controller`. Never trust a file's name or type header; never keep files on the server's disk in production.
- **AI output is untrusted input.** Wrap user text in tags and strip `<` `>`, ask for JSON, validate it with zod, and keep only ids that exist in our database. The AI never sets prices and never changes data.
- Secrets (API keys, the Cloudinary secret, the Paystack key) only in `.env`, read only through `config/env.ts`.
- A role is not enough for changing data: also check ownership in the service.
- A made-up id must give 404 (or 400), never a 500: check `isValidObjectId`.
- New feature = new folder with the same files + ONE `app.use(...)` line in `app.ts`.
- Write a plain-English comment above each step. Keep the existing style.

## Definition of done
1. `npm run typecheck` passes.
2. You ran it and tried to break it (wrong role, bad input, someone else's id).
3. You can explain every line to a classmate. If not, ask the AI to explain it, or delete it.

## First thing to ask the AI
"Before writing code, list the files you would create or change and what each does. Do not write code yet." Check the list against the table above, THEN ask for code.
