# Prodquiz — an in-house Octane AI alternative

A Shopify-native **product recommendation quiz** platform. Build quizzes, capture
zero-party data into Klaviyo, run A/B tests, and embed the quiz anywhere on your
storefront — the same core workflow as Octane AI's Shop Quiz, self-hosted and
fully yours.

> Built with **Next.js 14 (App Router) + TypeScript + Tailwind + Postgres (Prisma)**.

---

## Features

| Area | What you get |
| --- | --- |
| **Quiz builder** | Visual editor: questions (single/multi/email/phone/text), drag-free reorder, options with images, capture step, results config, theming, live preview. |
| **Recommendation engine** | Tag-weight scoring — each answer boosts products carrying given Shopify tags. Direct product boosts + collection boosts + graceful fallback. |
| **Email/SMS capture** | Zero-party data capture step (email / phone / name + consent) synced to **Klaviyo** (profile upsert + list subscription). |
| **Analytics** | Funnel (view → start → lead → results → add-to-cart), completion/lead rates, daily starts, most-popular answers, attributed revenue. |
| **A/B testing** | Variant groups with weighted traffic split and per-variant analytics. |
| **Storefront widget** | Drop-in `widget.js` — inline embed or floating popup — with iframe auto-resize. Works on any Shopify theme. |
| **Shopify integration** | OAuth install, Admin API product sync, webhooks (`app/uninstalled`). |
| **Demo mode** | Runs locally with seeded store, products, a sample quiz, and 30 days of analytics — no Shopify account required. |

---

## Quick start (local, demo mode)

Prereqs: **Node 18+** and **Docker** (for Postgres), or your own Postgres.

```bash
# 1. Start Postgres
docker compose up -d

# 2. Configure env
cp .env.example .env
#   The defaults work out-of-the-box with the docker Postgres + DEV_MODE=true.

# 3. Install deps
npm install

# 4. Create the schema + seed the demo store
npm run db:push
npm run db:seed

# 5. Run
npm run dev
```

Then open:

- **Admin:** http://localhost:3000/admin
- **Sample quiz:** http://localhost:3000/quiz/find-your-skincare-routine
- **Landing:** http://localhost:3000

In `DEV_MODE`, the admin automatically uses the seeded demo store, so you can
build quizzes and see analytics immediately.

---

## Connecting your own Shopify store

1. Create an app in the [Shopify Partner dashboard](https://partners.shopify.com).
2. Set:
   - **App URL:** `https://YOUR_APP/api/auth`
   - **Allowed redirection URL:** `https://YOUR_APP/api/auth/callback`
   - **Scopes:** `read_products`
3. Put the credentials in `.env`:
   ```env
   APP_URL="https://YOUR_APP"
   SHOPIFY_API_KEY="..."
   SHOPIFY_API_SECRET="..."
   DEV_MODE="false"
   ```
4. Install by visiting `https://YOUR_APP/api/auth?shop=your-store.myshopify.com`.
   On success the app stores an access token, **syncs your products**, sets a
   signed session cookie, and drops you into the admin.
5. (Optional) Register the `app/uninstalled` webhook to `https://YOUR_APP/api/webhooks`.

Re-sync products anytime from **Settings → Sync products from Shopify**.

---

## Embedding on your storefront

Open a quiz in the admin → **Embed**, and copy one of the snippets into your
theme (Online Store → Themes → Edit code, or a Custom Liquid block):

**Inline**
```html
<div id="prodquiz"></div>
<script src="https://YOUR_APP/widget.js"
  data-quiz="find-your-skincare-routine"
  data-shop="your-store.myshopify.com"
  data-mode="inline"
  data-target="#prodquiz"></script>
```

**Popup (floating button)**
```html
<script src="https://YOUR_APP/widget.js"
  data-quiz="find-your-skincare-routine"
  data-shop="your-store.myshopify.com"
  data-mode="popup"
  data-button-text="Take the quiz"></script>
```

The widget renders the quiz in an iframe that auto-resizes to its content.

---

## How the recommendation engine works

Each answer **option** carries `weights`: a map of `productTag → number`. When a
shopper finishes, the engine:

1. Sums the weights of every chosen option into a `tag → score` map.
2. Scores each product by the tags it carries (plus direct product/collection boosts).
3. Returns the top-N (configurable per quiz), with a fallback so results are never empty.

Example: choosing **Oily** (`oily: 30, cleanser: 5`) and **Breakouts & acne**
(`acne: 30, serum: 10`) ranks products tagged `oily`, `acne`, `serum`, `cleanser`
highest. Set weights per option in the builder (Questions tab → option → *Add tag weight*).

See `lib/recommendation.ts`.

---

## A/B testing

Click **A/B** on a quiz to spin up a variant. Both variants share an
*experiment group*; the embed keeps targeting the original handle and traffic is
split by `trafficWeight` at session start (`lib/abtest.ts`). The Analytics page
shows per-variant starts, completion rate, leads, and revenue so you can pick a winner.

---

## Project structure

```
app/
  admin/                 Admin dashboard (quizzes, builder, analytics, settings)
  quiz/[handle]/         Hosted + embeddable quiz player page
  api/
    auth/                Shopify OAuth (install + callback)
    quizzes/             Quiz CRUD, publish, duplicate, A/B variant
    products/            Product list + sync
    settings/            Klaviyo settings
    webhooks/            Shopify webhook receiver
    public/              Storefront API (quiz config, events, submit, leads)
components/
  admin/                 Sidebar, QuizList, QuizBuilder, SettingsForm, charts
  quiz/QuizPlayer.tsx    The customer-facing quiz experience
lib/
  recommendation.ts      Scoring engine (pure, testable)
  abtest.ts              Weighted variant selection
  analytics.ts           Event recording + dashboard aggregation
  shopify.ts             OAuth, HMAC, product sync
  klaviyo.ts             Profile upsert + list subscription
  session.ts             Signed shop session / DEV_MODE fallback
prisma/
  schema.prisma          Data model
  seed.ts                Demo store, products, sample quiz, 30d of analytics
public/widget.js         Storefront embed loader
```

---

## Deploying to production

### Render (one-click via Blueprint)

This repo includes `render.yaml`, which provisions the web service **and** Postgres
together and links them automatically.

1. **Render Dashboard → New → Blueprint** → connect this repo (it auto-detects `render.yaml`).
2. Render creates `prodquiz` (web) + `prodquiz-db` (Postgres) and runs the first build
   (`npm install && npm run build && npx prisma db push`).
3. Copy the service URL (e.g. `https://prodquiz-xxxx.onrender.com`) and set these in the
   service's **Environment** tab, then redeploy:
   - `APP_URL` = your Render URL
   - `SHOPIFY_API_KEY` = your Shopify app Client ID
   - `SHOPIFY_API_SECRET` = your Shopify app Secret
4. In your Shopify app, set **App URL** `…/api/auth` and **redirect** `…/api/auth/callback`,
   then install via `…/api/auth?shop=YOUR-STORE.myshopify.com`.

> The `free` Postgres and web plans are time-limited / cold-start. Upgrade both to a paid
> tier before going live on a real store.

### Other hosts (Vercel + Neon, Fly, your own server)

- Set all env vars (`DATABASE_URL`, `APP_URL`, `APP_SECRET`, Shopify keys, `DEV_MODE=false`).
- Sync the schema against the prod DB: `npx prisma db push` (or `prisma migrate deploy`).
- `npm run build && npm start`.

---

## Notes & roadmap

- **Add to cart**: the results CTA currently records an `add_to_cart` analytics
  event and sends the shopper to the product page. Direct AJAX add-to-cart needs
  variant-level sync — a natural next step (sync variants, then POST `/cart/add`).
- **Theme app extension**: the `widget.js` script works on any theme today; a
  Shopify theme-app-extension block can be added for one-click merchant install.
- **Auth hardening**: admin uses a signed shop cookie. For a fully embedded
  Shopify admin experience, layer in App Bridge session-token verification.
- **Logic jumps**: the `Option.nextQuestionId` field exists in the schema for
  branching; the player currently advances linearly.
```
