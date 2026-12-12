# OFFICEVERSE — Virtual Headquarters SaaS

OFFICEVERSE is a multi-tenant virtual headquarters platform for remote teams and enterprises, built with **React + TypeScript + Vite + Tailwind CSS**, a portable Web Standard backend API supporting **Cloudflare Pages Functions + Cloudflare D1 (SQLite)** in production as well as **Express + SQLite** for local development, and optional **Gemini AI** office assistance.

---

## Core Modules

1. **Authentication & Multi-Tenant Isolation** — Company registration, admin/employee login, PBKDF2-SHA256 password hashing, HMAC-SHA256 revocable DB sessions, role-based access control (`platform_owner`, `company_admin`, `manager`, `employee`, `guest`), and invitation acceptance.
2. **Virtual Headquarters** — Department floor zones, interactive live room occupancy, employee presence (`online`, `busy`, `away`, `offline`), attendance check-in/check-out, office announcements, and activity feed.
3. **Virtual Rooms** — Meeting, team, private (invite-only), and project rooms with member management and enter/leave presence.
4. **Team Communication** — Room channels, direct messages, external document link sharing (`http://`/`https://`), historical attachment metadata preservation, unread notifications, and reliable **2.5s adaptive HTTP polling** (Cloudflare Pages + D1 compatible without R2 or paid storage add-ons).
5. **Meetings** — Scheduling, participant RSVPs, structured agendas, meeting notes, and open-source **Jitsi Meet** / external meeting link workflows.
6. **Task Management & Projects** — Project workspaces, interactive Kanban board + list view, priorities, deadlines, progress tracking, and task comments.
7. **Employee Management** — Directory, department filters, seat limits, token-based invitations, access control, and attendance logs.
8. **Company Administration** — Branding, working hours, department CRUD, subscription plan switching, real usage statistics, and company audit logs.
9. **Analytics & Exports** — Live SQL-aggregated reports with monthly filtering, **UTF-8 CSV export**, and **PDF report generation**.
10. **AI Office Assistant** — Server-side Gemini integration (`GEMINI_API_KEY`) for meeting summaries, task description suggestions, weekly productivity briefs, and smart workspace search—with automatic deterministic fallback if no API key is configured.
11. **SaaS Platform Owner Console** — Multi-tenant management, activate/suspend/reactivate companies, extend trials, plan overrides, MRR overview, and platform-wide audit logs.

---

## Local Development Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template
cp .env.example .env

# 3. Start full-stack Vite + Express + SQLite dev server on port 3000
npm run dev
```

Demo seeded credentials (password for all demo accounts: `OfficeVerse2026!`):
- **Company Admin (Noor Tech):** `admin@noortech.sa`
- **Architect (Noor Tech):** `sara@noortech.sa`
- **SaaS Platform Owner:** `owner@officeverse.app`

---

## GitHub & Cloudflare Pages + D1 Deployment Guide

### Step 1: Push to GitHub
```bash
git init
git add .
git commit -m "Initial OFFICEVERSE release"
git branch -M main
git remote add origin https://github.com/YOUR_ORG/officeverse.git
git push -u origin main
```

### Step 2: Create Cloudflare D1 Database
```bash
npx wrangler login
npx wrangler d1 create officeverse-db
```
Copy the returned `database_id` into `wrangler.toml`:
```toml
[[d1_databases]]
binding = "DB"
database_name = "officeverse-db"
database_id = "<YOUR_DATABASE_ID>"
migrations_dir = "migrations"
```

### Step 3: Apply SQL Migrations & Optional Seed Data
```bash
# Production D1 schema migration
npx wrangler d1 migrations apply officeverse-db --remote

# Optional: apply initial demo data (idempotent INSERT OR IGNORE)
npx wrangler d1 execute officeverse-db --remote --file=./migrations/0002_seed_data.sql
```

### Step 4: Deploy to Cloudflare Pages
1. Open **Cloudflare Dashboard → Workers & Pages → Create → Connect to Git**.
2. Select your `officeverse` repository.
3. Configure build settings:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Under **Settings → Functions → D1 database bindings**, add binding `DB` pointing to `officeverse-db` (no R2 bucket or object storage binding is needed).
5. Under **Settings → Environment variables**, set:
   - `SESSION_SECRET`: a strong random 32+ character string (Encrypted Secret).
   - `GEMINI_API_KEY` *(optional)*: your Gemini API key if enabling generative AI summaries.
6. Trigger deployment. Cloudflare Pages will serve `dist/` as static assets and automatically route `/api/*` through `functions/api/[[route]].ts`.
