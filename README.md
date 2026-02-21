# GWS Dev.TO Article Scraper

Production-focused full-stack application that scrapes Dev.to by tag, stores normalized articles in SQLite, presents them in a React dashboard, and sends branded HTML email digests.

## Overview

This app provides:

- Automated article ingestion from Dev.to API tags.
- Incremental scraping using `lastScrapeTime` metadata.
- Article categorization into `csharp` and `javascript`.
- UI for manual scrape and manual send.
- CLI automation for scrape + email send.
- Daily scheduled scrape/send via cron.

## Architecture

- `client` (React + Vite) runs on `http://localhost:6799`
- `server` (Express) runs on `http://localhost:6798`
- Vite proxies `/api/*` to the Express backend
- `better-sqlite3` persists data in `devto_scraper.db` at project root
- `nodemailer` sends branded HTML emails

## Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 18, Vite 5 | Dashboard UI and interaction flow |
| Backend | Node.js, Express 4 | API, scheduling, email orchestration |
| Database | SQLite (`better-sqlite3`) | Local file DB for articles + metadata |
| HTTP | Axios | Dev.to fetch + client API calls |
| Email | Nodemailer | HTML template + inline logo attachment |
| Scheduling | node-cron | Daily run at 08:00 server local time |
| Tooling | concurrently, nodemon | Multi-process dev + backend watch mode |

## Database

- Engine: SQLite
- File: `devto_scraper.db`
- Schema source: `server/models/db.js`

### `articles` table

| Column | Type | Constraints / Purpose |
|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` |
| `title` | `TEXT` | `NOT NULL`, `UNIQUE` |
| `url` | `TEXT` | `NOT NULL`, `UNIQUE` |
| `image` | `TEXT` | Optional cover image URL |
| `category` | `TEXT` | `NOT NULL`, `CHECK(category IN ('csharp','javascript'))` |
| `tags` | `TEXT` | JSON stringified tag array |
| `author` | `TEXT` | Article author |
| `description` | `TEXT` | Article description |
| `publishedAt` | `DATETIME` | Original publish timestamp |
| `scrapedAt` | `DATETIME` | Defaults to current timestamp |
| `createdAt` | `DATETIME` | Defaults to current timestamp |
| `updatedAt` | `DATETIME` | Defaults to current timestamp |

Indexes:

- `idx_category_scraped` on `(category, scrapedAt DESC)`
- `idx_url` on `(url)`

### `metadata` table

| Column | Type | Constraints / Purpose |
|---|---|---|
| `key` | `TEXT` | `PRIMARY KEY` |
| `value` | `TEXT` | Stored metadata value |
| `updatedAt` | `DATETIME` | Auto-updated timestamp |

Current key used:

- `lastScrapeTime` (initialized to 7 days back on first run)

## Scraping Model

Configured tags (see `server/services/scrapingService.js`):

- `csharp` -> category `csharp`
- `blazor` -> category `csharp`
- `javascript` -> category `javascript`

Behavior:

- Pull up to `100` articles per tag (`per_page=100`).
- Deduplicate by URL.
- Only persist articles newer than `lastScrapeTime`.
- Update `lastScrapeTime` only when new articles are found.

## API Endpoints

Base URL: `http://localhost:6798/api`

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/articles` | Returns grouped articles `{ csharp, javascript }` |
| `GET` | `/articles/:category` | Returns one category list |
| `POST` | `/scrape` | Triggers manual scrape run |
| `POST` | `/email/send` | Sends email with posted article payload |
| `POST` | `/email/send-test` | Backward-compatible alias for `/email/send` |
| `POST` | `/email/send-daily` | Sends last 24h scraped digest |

Health endpoint:

- `GET /health`

## Environment Configuration

Create `server/.env`:

```env
PORT=6798
NODE_ENV=development

SENDER_EMAIL=sender@example.com
REPLY_TO_EMAIL=no-reply@example.com
RECIPIENT_EMAIL=recipient@example.com

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your_smtp_user
SMTP_PASS=your_smtp_password_or_app_password
```

Notes:

- `MONGODB_URI` may exist in older env files but is not used by the current codebase.
- Do not commit real SMTP credentials.
- Copy `server/.env.example` to `server/.env` and use your private values.

## Installation

```bash
npm install
npm run install-all
```

## Run Modes and CLI Commands

From repository root:

| Command | What it does |
|---|---|
| `npm run dev` | Starts client + `server:auto` (reuses healthy backend if already running) |
| `npm run dev:test` | Starts client + backend with `nodemon` |
| `npm run client` | Starts Vite client only |
| `npm run server` | Starts backend only |
| `npm run server:auto` | Starts backend only if not already healthy |
| `npm run server:dev` | Starts backend with nodemon |
| `npm run email:send` | Scripted workflow: start/reuse backend, scrape, collect, send email |
| `npm run send scraped` | Routed send command (same behavior path for scrape/send automation) |
| `npm run install-all` | Installs root/client/server dependencies |

From outside this repo:

```bash
npm --prefix /absolute/path/to/GWSDEVScrape run send scraped
```

## How-To Guide

### 1) First-time setup

```bash
npm install
npm run install-all
```

Configure `server/.env` with valid SMTP credentials.

### 2) Start the app locally

```bash
npm run dev
```

Open `http://localhost:6799`.

### 3) Scrape and send from UI

1. Click `Manually Scrape Now`.
2. Review articles grouped by category.
3. Click `Send Articles & Refresh`.

Behavior:

- Sends the currently displayed articles.
- Refreshes with latest saved/fetched data afterward.

### 4) Scrape and send from CLI (headless)

```bash
npm run email:send
```

This script:

1. Ensures a compatible backend is running.
2. Calls `/api/scrape`.
3. Pulls `/api/articles`.
4. Sends payload to `/api/email/send`.

### 5) Direct API usage (manual)

```bash
# Trigger scrape
curl -X POST http://localhost:6798/api/scrape

# Inspect grouped articles
curl http://localhost:6798/api/articles

# Trigger daily email logic
curl -X POST http://localhost:6798/api/email/send-daily
```

## Scheduled Job

Defined in `server/server.js`:

- Cron expression: `0 8 * * *`
- Time: every day at 08:00 (server local timezone)
- Action: scrape first, then send daily email

## Project Structure

```text
GWSDEVScrape/
├── client/
│   ├── public/
│   ├── src/
│   └── package.json
├── server/
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── .env
│   └── package.json
├── scripts/
├── devto_scraper.db
└── README.md
```

## Troubleshooting

### `EADDRINUSE: 6798`

```bash
lsof -ti :6798 | xargs kill
npm run dev
```

### Dev server starts but API requests fail

- Confirm backend health: `curl http://localhost:6798/health`
- Confirm Vite proxy target in `client/vite.config.js` points to `6798`

### Email send fails

- Verify SMTP credentials and provider settings in `server/.env`
- Check backend logs for nodemailer errors

## License

Proprietary - GWS App
