# 🍽️ PetPuja AI — Restaurant Revenue Intelligence & Voice Copilot

A full-stack system that tells restaurant owners **what to charge, what to bundle, and what to cut** — backed by real Swiggy menu data — plus a **voice/kiosk ordering copilot** that feeds live orders back into the same dashboard.

---

## What it does

**For the owner (admin account)**
- **Dashboard** — revenue, profit, average order value and order volume for your restaurant, benchmarked against the wider market.
- **Menu intelligence** — every dish scored on margin, volume and popularity, then classified on the Boston Matrix (Star / Plow Horse / Puzzle / Dog).
- **Price optimizer** — a raise / lower / bundle / hold recommendation per dish, with the reasoning and the estimated profit impact.
- **Combos** — pairs that already sell together, discovered by market-basket analysis, with lift and suggested combo price.
- **Order monitor** — live feed of voice, kiosk and POS orders with kitchen-ticket (KOT) view and status progression.
- **Menu setup** — add and remove dishes; changes sync straight to the voice and kiosk ordering flows.

**For the customer (user account)**
- **Voice ordering** — speak an order in English, Hindi, Hinglish or Gujarati; it resolves quantities, modifiers and ambiguous items ("which pizza?").
- **Digital menu** — browse by category and build an order by tapping, with AI combo suggestions at checkout.

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Python 3.9+ (only needed if you want to regenerate the ML data)
- MongoDB — either running locally on port 27017, or a MongoDB Atlas connection string

The repo already ships with pre-computed ML output in `backend/data/`, so **you can skip Step 3 entirely** unless you want to regenerate it.

---

### Step 1 — Configure the backend

Create `backend/.env`:

```env
PORT=3001
JWT_SECRET=any_long_random_string
MONGO_URI=mongodb://127.0.0.1:27017/restaurant-ai
```

For MongoDB Atlas, use your `mongodb+srv://…` URI instead.

### Step 2 — Start the backend

```bash
cd backend
npm install
node scripts/seedMenu.js   # first run only — loads the starter menu into MongoDB
npm run dev                # http://localhost:3001
```

You should see `✅ Connected to MongoDB (restaurant-ai)`. If you see a connection error, the app will still boot but every auth, menu and ordering route will fail — fix `MONGO_URI` first.

### Step 3 — (Optional) Regenerate the ML data

Only needed if you change the datasets or the engines. Requires the two Swiggy CSVs in `datasets/`.

```bash
cd backend/ml/python
pip install pandas numpy textblob mlxtend
python pipeline.py
```

Writes to `backend/data/`:
- `menu_analytics.json` — market-wide dish metrics, KPIs, category summary, daily trend
- `restaurant_registry.json` — per-restaurant stats and top-100 dish lists
- `price_suggestions.json` — per-restaurant price recommendations
- `combo_rules.json` — market-basket combo rules
- `sentiment_scores.json` — per-dish sentiment

> The backend caches these files in memory on first read. **Restart the backend after regenerating them.**

### Step 4 — Start the frontend

```bash
cd frontend
npm install
npm run dev     # http://localhost:5173
```

Vite proxies `/api` to `http://localhost:3001`, so no frontend `.env` is needed for local development.

### Step 5 — Create an account

Register at http://localhost:5173/register:

- **Owner** — pick a restaurant name that exists in the market registry. `Domino's Pizza` has the richest data. Matching is case-insensitive; hit `GET /api/analytics/restaurants?q=<search>` to list valid names.
- **Customer** — no restaurant name needed; lands on the voice/kiosk ordering screens.

> Only ~50 of the 862 restaurants in the registry carry dish-level data. An owner account for one of the other 812 gets valid KPIs and pricing but an empty dish table — the UI says so explicitly rather than showing blanks.

---

## 🧪 Smoke-testing the API

```bash
curl http://localhost:3001/api/health
curl http://localhost:3001/api/combos

# Voice parse (no auth required)
curl -X POST http://localhost:3001/api/voice/parse \
  -H "Content-Type: application/json" \
  -d '{"transcript":"I want two paneer pizzas and one coke"}'
```

Analytics and pricing routes need a JWT — register, then pass the token as an `x-auth-token` header.

---

## ☁️ Deployment on Vercel

1. Provision a remote MongoDB instance (MongoDB Atlas).
2. Push to GitHub and import the repo as a Vercel project.
3. Set environment variables:
   - `MONGO_URI` — `mongodb+srv://…`
   - `JWT_SECRET` — a long random string
   - `VITE_API_URL` — `/api`
4. Deploy. `vercel.json` builds the Vite frontend to `frontend/dist` and mounts `backend/server.js` as serverless functions.

---

## 🏗️ Project Structure

```
restaurant-ai/
├── datasets/
│   ├── swiggy.csv                    # restaurant-level data
│   ├── swiggy_all_menus_india.csv    # dish-level menu data
│   └── schema.sql                    # reference SQL schema (not used at runtime)
│
├── backend/
│   ├── server.js                     # Express entry point (port 3001)
│   ├── middleware/auth.js            # JWT verification
│   ├── models/                       # User, MenuItem (Mongoose)
│   ├── routes/
│   │   ├── auth.js                   # POST /api/auth/register|login
│   │   ├── analytics.js              # GET  /api/analytics/*
│   │   ├── combos.js                 # GET  /api/combos
│   │   ├── pricing.js                # GET  /api/pricing
│   │   ├── menu.js                   # CRUD /api/menu
│   │   ├── voice.js                  # POST /api/voice/parse|upsell|confirm
│   │   └── orders.js                 # GET/POST/PATCH /api/orders
│   ├── scripts/seedMenu.js           # loads data/menu.json into MongoDB
│   ├── ml/python/
│   │   ├── pipeline.py               # master orchestrator
│   │   ├── revenue_engine.py         # margin, velocity, Boston Matrix
│   │   ├── combo_engine.py           # market-basket analysis
│   │   ├── price_optimizer.py        # demand-based pricing
│   │   └── sentiment_engine.py       # review sentiment
│   └── data/                         # generated JSON + menu.json
│
└── frontend/src/
    ├── App.jsx                       # router, top bar, role-based nav
    ├── Dock.jsx                      # magnifying nav dock
    ├── api.js                        # axios client + JWT interceptor
    ├── index.css                     # design tokens + component classes
    ├── context/AuthContext.jsx
    └── pages/                        # Dashboard, MenuAnalytics, PricingPage,
                                      # CombosPage, OrderMonitor, ManageMenu,
                                      # CustomerHome, VoiceCopilot, VisualMenu,
                                      # Login, Register
```

---

## 🤖 AI Modules

**Revenue Intelligence** — contribution margin using category-aware cost ratios (beverages 18–25%, mains 48–52%, etc.), sales velocity, popularity score (volume + sentiment + rating), and Boston Matrix classification on a median split of popularity vs margin.

**Price Optimization** — scores each dish on demand (percentile rank *within* its restaurant, so chains don't crush independents) against margin, then recommends:
- high demand + low margin → **raise**
- low demand + high margin → **lower**
- low demand + low margin → **bundle**
- high demand + high margin → **hold** (small nudge to test the ceiling)

Every suggestion is floored at cost recovery and rounded to a menu-friendly ₹5.

**Combo Recommendation** — market-basket analysis producing support, confidence and lift, with an 8% combo discount applied.

**Sentiment Analysis** — TextBlob polarity per dish, falling back to a rating proxy; feeds the popularity score.

**Voice Copilot** — Hinglish/Hindi/Gujarati keyword map (including native script), word-to-number conversion, modifier extraction, ambiguity detection ("which pizza?"), and Fuse.js fuzzy matching against the live MongoDB menu. Browser speech capture via the Web Speech API.

---

## 🎨 Design System

Warm cream & terracotta — chosen so dense tables and charts stay legible while reading as a food brand rather than a fintech dashboard.

| Token       | Value     | Use                        |
|-------------|-----------|----------------------------|
| Canvas      | `#FBF7F0` | page background            |
| Surface     | `#FFFFFF` | cards                      |
| Sand        | `#F3EBDF` | table headers, subtle fills|
| Line        | `#E8DDCC` | borders                    |
| Ink         | `#2B1D16` | headings, primary text     |
| Ink soft    | `#6B5749` | body text                  |
| Ink mute    | `#9C8877` | labels, captions           |
| Clay        | `#C0472F` | primary action (terracotta)|
| Saffron     | `#E08A3C` | accent, highlights         |
| Basil       | `#2F7D5B` | positive / raise price     |
| Chili       | `#B03A2E` | negative / lower price     |
| Font        | Outfit    | Google Fonts               |

Tokens live in both `frontend/src/index.css` (CSS custom properties) and `frontend/tailwind.config.js` (Tailwind colours), so utility classes and inline styles stay in sync.

---

## 📡 API Reference

| Method | Endpoint                          | Auth | Description                         |
|--------|-----------------------------------|------|-------------------------------------|
| GET    | `/api/health`                     | —    | Health check                        |
| POST   | `/api/auth/register`              | —    | Create account, returns JWT         |
| POST   | `/api/auth/login`                 | —    | Sign in, returns JWT                |
| GET    | `/api/analytics/restaurants`      | —    | Valid restaurant names (`?q=` filter)|
| GET    | `/api/analytics/revenue`          | JWT  | KPI summary + market benchmark      |
| GET    | `/api/analytics/menu`             | JWT  | Per-dish analytics for your store   |
| GET    | `/api/analytics/trends`           | JWT  | 30-day revenue/profit curve         |
| GET    | `/api/pricing`                    | JWT  | Price recommendations, top 100      |
| GET    | `/api/combos`                     | —    | Combo rules by profit uplift        |
| GET    | `/api/combos/top`                 | —    | Top 5 by lift                       |
| GET    | `/api/menu`                       | —    | All menu items                      |
| POST   | `/api/menu`                       | —    | Add a menu item                     |
| PUT    | `/api/menu/:id`                   | —    | Update a menu item                  |
| DELETE | `/api/menu/:id`                   | —    | Remove a menu item                  |
| POST   | `/api/voice/parse`                | —    | Transcript → structured order       |
| POST   | `/api/voice/upsell`               | —    | Combo suggestions for a cart        |
| POST   | `/api/voice/confirm`              | —    | Confirm order → KOT                 |
| GET    | `/api/voice/menu`                 | —    | Live menu for the kiosk picker      |
| GET    | `/api/orders`                     | —    | All orders (newest first)           |
| POST   | `/api/orders`                     | —    | Create an order                     |
| GET    | `/api/orders/:id`                 | —    | Single order                        |
| GET    | `/api/orders/:id/kot`             | —    | Kitchen order ticket                |
| PATCH  | `/api/orders/:id/status`          | —    | Update order status                 |

> Orders are held in memory for the demo, so they reset when the backend restarts.

---

## 🏆 Demo Flow

1. **Dashboard** — revenue KPIs against market benchmarks, growth curve, category mix.
2. **Menu intelligence** — walk the Boston Matrix: which dishes are Stars, which are Dogs.
3. **Pricing** — filter to "Raise" and read the reasoning behind a recommendation.
4. **Combos** — show a discovered pair with its lift and combo price.
5. **Voice** — say *"Ek paneer pizza aur do coke"* → parsed order → combo upsell → KOT.
6. **Order monitor** — that order appears live; advance it Confirmed → Preparing → Ready.
