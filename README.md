# YaadRakho — Smart Expense & Subscription Tracker

**Never Miss a Renewal. Never Waste Money.**

YaadRakho is a unified **Expense Tracker** and **Subscription Tracker** with proactive overspending warnings, Google Calendar device reminders, and complete **two-way Telegram Bot** integration (`@yaadrakho_web_bot`).

All calculations, spending predictions, affordability checks, quick-text parsing, and budget alerts are **100% deterministic** (pure integer-paise arithmetic, regex/keyword dictionaries, and rule-based thresholds). **No AI API keys or paid notification services are required.**

---

## Key Architecture & Two Sections

### 1. Expense Tracker (New)
- **Expense Overview** — 12 live KPIs, monthly budget progress bar, category pie chart, 14-day daily spending graph, Expense vs Subscription chart, reserved upcoming bills, rule-based forecast, proactive warnings, and Telegram sync status.
- **Expenses & History** — Full CRUD, search, filter by category/payment/date, sort, Daily/Weekly/Monthly/Yearly views, recurring bills manager, and formula-safe CSV export.
- **Budget Planner & Financial Setup** — Student-friendly optional income/pocket money, monthly budget, savings goal, daily limit, reset date, timezone, category-wise budgets, and Hackathon Live Demo Mode (`₹10,000 budget / ₹7,500 expenses / ₹2,000 reserved → ₹500 Safe to Spend`).
- **Expense Analytics** — Budget vs Actual bar chart, category share, daily trend line, period comparison, 14-day spending heatmap, payment method breakdown, largest expenses, and period CSV downloads.
- **Smart Alerts** — Toggle monthly/category/daily/large-expense/prediction/shortfall alerts, configure Daily/Weekly/Monthly scheduled Telegram reports, quiet hours, alert history, and live test triggers.

### 2. Subscription Tracker (Preserved Intact)
- Dashboard, My Subscriptions, Upcoming Renewals, Calendar (with Google Calendar OAuth sync for device notifications), Analytics, Telegram Alerts, Notification History, Smart Assistant (rule-based), and Settings.
- Marking a subscription renewed (from web **or** Telegram) automatically logs a linked expense in the `Subscriptions` category using a unique `renewal_occurrence_id` so duplicates are impossible.

---

## Two-Way Telegram Bot (`@yaadrakho_web_bot`)

Every action made in Telegram updates the exact same PostgreSQL database and appears immediately on the website.

- **Unified Menu (`/start`, `/menu`, `/dashboard`)** — Shows live Budget, Total Expenses, Remaining, Upcoming Payments, Safe to Spend, and interactive buttons.
- **Interactive 6-Step Add Expense Wizard** — Persisted in `telegram_sessions` so server restarts never break mid-flow entries. Includes Large Expense warnings before saving.
- **Rule-Based Quick Entry (Zero AI)** — Send `/add 250 food pizza`, `/add 500 petrol`, `₹200 coffee`, or `100 auto` for instant editable confirmation. Unrelated chat messages are ignored.
- **Full Command Suite** — `/expenses`, `/edit`, `/delete`, `/undo`, `/today`, `/yesterday`, `/weekly`, `/monthly`, `/history`, `/category`, `/payment`, `/recurring`, `/budget`, `/setbudget`, `/setcategory`, `/balance`, `/daily`, `/savings`, `/prediction`, `/canibuy <amt> <item>`, `/income`, `/goal`, `/report`, `/analytics`, `/export` (sends CSV file directly in Telegram), `/top`, `/compare`, `/alerts`, `/setalert`, `/largeexpense`, `/addsub`, `/subscriptions`, `/upcoming`, `/dates`, `/paused`, `/stop`, `/enable`.

---

## Zero-Cost Architecture & Quotas

| Layer | Service | Free-Tier Considerations |
| :--- | :--- | :--- |
| Frontend | React 19 + Vite + TypeScript + Tailwind CSS v4 + Recharts | Static assets; zero paid UI libraries. |
| Backend | Node.js + Express (`server.ts`) | Runs web APIs, Telegram webhook/polling, and 15-second background scheduler. |
| Database | PostgreSQL (Cloud SQL / Supabase / Neon compatible via Drizzle ORM) | Integer minor units (`paise`) for all monetary columns; indexed queries to minimize reads/writes. |
| Authentication | Firebase Authentication (Spark Plan) | Google Sign-In & optional email/password. No billing required for standard auth. |
| Notifications | Official Telegram Bot API (`https://api.telegram.org`) | Completely free within Telegram rate limits (~30 msg/sec global, 1 msg/sec per chat). |
| Calendar Sync | Google Calendar API v3 (`calendar.events.owned` scope) | Optional device-notification sync inside Subscription Tracker Calendar. |

---

## Required Environment Variables

Configure secrets via AI Studio **Settings → Secrets** or a `.env` file (never commit secrets):

- `TELEGRAM_BOT_TOKEN` — Official BotFather HTTP API token (backend only; never expose to frontend).
- `TELEGRAM_BOT_USERNAME` — Optional bot handle without `@` (auto-detected via `getMe`).
- `TELEGRAM_WEBHOOK_SECRET` — Optional secret token for verifying `POST /api/telegram/webhook`.
- `APP_BASE_URL` — Public HTTPS origin for webhook registration and Telegram "Open Website" button.
- `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`, `DATABASE_URL` — PostgreSQL connection settings (automatically injected by Cloud SQL setup).

---

## Setup & Deployment

1. **Install & build**
   ```bash
   npm install
   npm run build
   ```
2. **Start server**
   ```bash
   npm start
   ```
   The server listens on port `3000`, serves the built app, runs automatic Telegram polling (or HTTPS webhook when registered), and runs the 15-second background scheduler for subscription reminders and scheduled Daily/Weekly/Monthly expense reports.
3. **Avoid unexpected charges**
   - Keep `TELEGRAM_BOT_TOKEN` exclusively on the server.
   - Use **no AI API keys** (none are required or referenced).
   - Scheduled background jobs only send Telegram messages when alerts/reports are enabled and due, deduplicated via `unique_alert_key` in `expense_alert_history` and `update_id` in `telegram_processed_updates`.
   - Note: Free hosting and database tiers have sleep windows, storage caps, and bandwidth limits — never assume unlimited free traffic.
