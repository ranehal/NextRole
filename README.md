# 🎯 NextRole · SOTA Job Analytics & Application Tracker

[![Live on Vercel](https://img.shields.io/badge/Live-rolenext.vercel.app-black?style=for-the-badge&logo=vercel)](https://rolenext.vercel.app)
[![CI](https://github.com/ranehal/NextRole/actions/workflows/ci.yml/badge.svg)](https://github.com/ranehal/NextRole/actions/workflows/ci.yml)
[![Vercel Web Analytics](https://img.shields.io/badge/Analytics-Vercel_Web_Analytics-black?style=for-the-badge&logo=vercel)](https://vercel.com/docs/analytics)
[![Supabase Database](https://img.shields.io/badge/Database-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)
[![React 19](https://img.shields.io/badge/Frontend-React_19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![Vite 8](https://img.shields.io/badge/Bundler-Vite_8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev)
[![Tailwind CSS](https://img.shields.io/badge/Styles-Tailwind_CSS_4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com)
[![Security Hardened](https://img.shields.io/badge/Security-Cyberattack_Proof-blueviolet?style=for-the-badge&logo=shield)](vercel.json)

<a href="https://ranehal.vercel.app/showcase/nextrole-trailer.mp4">
  <img src="showcase/nextrole-trailer.gif" width="100%" alt="NextRole launch trailer: the landing page opens, a search narrows the board, a role's description opens, and the role is ticked off.">
</a>

<p align="center">
  <b><a href="https://ranehal.vercel.app/showcase/nextrole-trailer.mp4">▶ Watch the 33-second launch trailer with sound</a></b>
  &nbsp;·&nbsp; <a href="showcase/nextrole-trailer.mp4">video file in this repo</a>
</p>

A state-of-the-art Job Analytics and Application Tracking platform engineered for modern tech job portals and recruitment ecosystems. Features a local-first reactive UI built with **React 19 + Vite 8 + Tailwind CSS**, cloud persistence via **Supabase**, and production-ready, cyberattack-proof deployment on **Vercel** with **Vercel Web Analytics**.

**🔗 Live app:** https://rolenext.vercel.app

> **Sign-in:** the landing page is public; the board opens after signing in with Google. No user database: the profile lives in a signed, HttpOnly cookie.

> **Privacy model:** the database stores **job listings only**. Your progress (which roles you applied to) is kept **only in your own browser's cookies** — compact hashed tokens, never uploaded, never shared across browsers.

Following **YAGNI** principles, local-first performance, cookie-only progress, and **one-liner operational simplicity**.

---

## ✨ Key Features & Capabilities

- 🤖 **Smart Ostad Auto-Search Replacement**: Automatically detects internal job portal links (`ostad.com` / `ostad.app`) and seamlessly converts the primary action button to **Auto Search** (direct Google search for `[Role Title] [Company Name]`), while preserving verified **Direct Apply** links for external careers pages, LinkedIn, and application forms.
- 🎨 **Zebra Striped Rows for Scannability**: Distinct alternating row contrasts (`#FDFBF7` even vs `#ECE5D8` tactile sand odd in light mode; `#12100E` even vs `#181613` odd in dark mode) ensuring effortless scanning across all 9 data table columns.
- 🏢 **Colorised Same Company Branding**: Deterministic 12-palette company color engine. All roles from the same company (e.g. Brandsquare, CSM Bangladesh, micro1, Eshal AI) share an identical signature badge, dot indicator, and border styling, with instant 1-click company filtering.
- 🔎 **2x More Hover Zoom on Company Logos**: Hovering over company cards scales logos by **8.4x** (`scale-[8.4]`, 2x larger than previous iterations) with `transform-gpu` acceleration, elevated `z-[99999]` depth, glowing orange ring accents, and deep drop shadows.
- ⚡ **Powerful Local-First Cache System**:
  - **Zero-Latency Startup**: Datasets are cached in `localStorage`; returning users experience 0ms load times with zero layout shift or spinner delay.
  - **Fetch Once (Don't Fetch Same Twice)**: Once data is fetched, the app operates completely local-first without redundant network roundtrips.
  - **Targeted JD Description Cache**: Full job descriptions are cached locally upon first read, opening instantly on subsequent views.
  - **Full State & Filter Memory**: Automatically preserves theme, custom freshness day thresholds, active tab, search queries, category filters, experience levels, selected skills, work modes, and sort directions across browser restarts.
  - **Cookie-Only, Browser-Isolated Progress**: Applied marks live only in first-party cookies (`nr_p0`…`nr_p3`) as compact 7-char FNV-1a hashes of each job URL (~550 roles per cookie), so headers stay tiny (no HTTP 431) and nothing personal is ever sent to the database.
  - **Offline CSV Sync Engine**: Edits made to `jobs.csv` sync via the Vite watcher to `public/jobs.csv` / `public/jobs.json` (with the `applied` column stripped).
- 🛡️ **Vercel Push Ready & Cyberattack-Proof**:
  - **Payload Validation & Sanitization**: Strict URL validation, boolean enforcement, and payload size bounds prevent XSS, prototype pollution, and SQL/parameter injection.
  - **Strict HTTP Security Headers**: Hardened in `vercel.json` with Content Security Policy (CSP), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security` (HSTS), and restrictive `Permissions-Policy`.
- 📊 **Shifted Header Analytics Ribbon**: Top executive KPIs (`Total`, `Active`, `New Today`, `Closing Soon`, `Passed`, `Applied %`, `Direct Mails`) are consolidated in the header, with a collapsible deep **Analytics Insights Deck** featuring velocity funnel charts and skill leaderboards.
- ↕️ **Interactive All-Column Sorting**: Bidirectional sorting (`▲` / `▼` / `↕`) across every table column: `#` (Index), `Applied`, `Role & Categorisation`, `Company`, `Skills Count`, `Mode`, `Salary`, `Email Availability`, and `Deadline`.
- ✉️ **Direct HR Email Actions**: 1-click `mailto:` launch and clipboard copy buttons for verified recruiter email addresses.

---

## 🏗️ Architecture & SOTA Stack: Decoupled Catalog & Private Progress

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│ NextRole Web Client (React 19 + Vite 8 + Tailwind CSS)                                          │
│ • Private Browser Cache (localStorage): Checkboxes, Progress %, Settings, Filters                │
│ • Offline CSV Sync Engine: Syncs offline CSV edits directly into browser cache                  │
│ • Zebra Striped Rows & Colorised Company Badges · 8.4x GPU-Accelerated Logo Hover Zoom           │
└─────────────────────────────────┬─────────────────────────────┬─────────────────────────────────┘
                                  │                             │
                                  ▼                             ▼
                    ┌───────────────────────────┐ ┌───────────────────────────┐
                    │     Local Data Files      │ │   Supabase Cloud DB       │
                    │   jobs.csv / public JSON  │ │   (public.jobs table)     │
                    │   (Offline Edits Source)  │ │   (Master Listings Repo)  │
                    └───────────────────────────┘ └───────────────────────────┘
```

### Architecture Principles:
1. **Job Listings Catalog (Supabase)**:
   - Scraped job listings (`title`, `company`, `salary`, `deadline`, `skills`, `jds`) are uploaded and pushed to Supabase.
   - Supabase serves as the centralized, shared job directory for all visitors and builds.
2. **Progress & Checkboxes (Browser Cache per Person)**:
   - Checkbox marks and applied percentages are stored only in this browser's cookies; filters/settings use `localStorage`.
   - Individual checkbox clicks do not mutate Supabase records or pollute other users' sessions.
3. **Offline CSV Sync Engine**:
   - Edits made to `jobs.csv` offline are automatically tracked by Vite dev middleware, synced to `public/jobs.csv` and `public/jobs.json`, and merged into the browser cache.
   - Dedicated "Sync CSV" button in the dashboard allows 1-click re-syncing from local files or file drag-and-drop.

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend UI** | React 19, Vite 8, Tailwind CSS | Ultra-fast dashboard, responsive data table, real-time search, filters, and JD slide-over drawer |
| **Progress Cache** | `src/cache.js` (`localStorage`) | Isolated, per-browser application tracking, zero cookie bloat, zero auto-refreshes |
| **Cloud Database** | [Supabase](https://supabase.com) PostgreSQL | Centralized public repository of job listings, taxonomies, and discovery timestamps |
| **Offline CSV Sync** | PapaParse + Vite Watcher | Keeps public listings fresh; optional manual import of applied marks into cookies |
| **Deployment** | Vercel + Web Analytics | Static hosting, serverless `/api/jobs`, edge security headers, privacy-friendly page analytics |

---

## 🎬 Landing Page

The site opens on a scroll-driven landing page (`src/landing/`) built with GSAP ScrollTrigger; the dashboard is one click away.

- **`/` shows the landing page, `/#board` opens the dashboard directly.** Bookmark `/#board` to skip the landing page. Reloading on `#board` keeps you on the board at your saved scroll position.
- Scrolling on past the footer lifts the page and reveals the board (`usePullToBoard.js`); let go early and it drops back.
- The orange logo in the dashboard header returns to the landing page; the browser back button works both ways.
- Job cards on the landing page are real listings. Clicking one opens the board with that job's description drawer; category tiles and tab links open the board already filtered.
- It is a separate lazy-loaded chunk in its own fixed layer with its own scroll container, so it never touches the dashboard's state or saved scroll position, and `/#board` visits do not download it.
- Sounds are synthesised with the Web Audio API (no audio files) and start after the first click or key press. The speaker icon in the landing nav mutes them; the choice is remembered.
- Generic stock pictures used in place of a real logo are hidden on the landing page (the company's initials show instead). The list is `IGNORED_LOGO_FILES` in `src/landing/data.js`; it matches by file name.
- `prefers-reduced-motion` is respected: the intro, marquees and falling chips are skipped or shown settled.

---

## 🚀 Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Launch Local Development Server
```bash
npm run dev
```

### 3. Build for Production
```bash
npm run build
```

### 4. Preview Production Build
```bash
npm run preview
```

---

## ☁️ Deployment (Vercel only)

The single live deployment is **https://rolenext.vercel.app**, configured by [`vercel.json`](vercel.json). GitHub Actions ([`ci.yml`](.github/workflows/ci.yml)) only checks that the build passes; it does not deploy.

1. Set the server-side environment variables in Vercel → Project → Settings → Environment Variables (Production):
   - `SUPABASE_URL` — `https://<project-ref>.supabase.co`
   - `SUPABASE_SECRET_KEY` — a Supabase **secret** key (never commit it; `api/jobs.js` reads it from env only)
   - `GOOGLE_CLIENT_ID` — the OAuth **web client** ID from Google Cloud. Every origin that shows the sign-in button must be listed under its *Authorized JavaScript origins* (currently the live site and `http://localhost:5173`).
   - `AUTH_SECRET` — a long random string that signs the session cookie. Changing it signs everyone out.
2. Deploy to production:
   ```bash
   vercel --prod
   ```
   [`.vercelignore`](.vercelignore) keeps `.env*`, scraper scripts, logs and CSV backups out of the upload.

### Analytics
[Vercel Web Analytics](https://vercel.com/docs/analytics) is mounted in [`src/main.jsx`](src/main.jsx) via `<Analytics />`. It is cookie-free and records page views only — never job progress. View it in Vercel → Project → **Analytics**.

---

## 🛡️ Cybersecurity & Privacy Architecture

NextRole adheres to rigorous web application security and user privacy standards:

1. **HTTP Security Headers (`vercel.json`)**:
   - **Content-Security-Policy (CSP)**: Locks script, font, image, and connect sources to trusted endpoints (`self`, Supabase, Ostad CDN, Google Fonts, Google Sign-In, and Google Search).
   - **X-Frame-Options (`DENY`)**: Eliminates clickjacking risks.
   - **X-Content-Type-Options (`nosniff`)**: Prevents MIME-type confusion attacks.
   - **Referrer-Policy (`strict-origin-when-cross-origin`)**: Protects user browsing context on external links.
   - **Permissions-Policy**: Disables camera, microphone, geolocation, and payment APIs for total user privacy.
   - **Strict-Transport-Security (`HSTS`)**: Enforces HTTPS connections with subdomains included.
   - **Cross-Origin-Opener-Policy (`same-origin-allow-popups`)**: Isolates the page from other sites' windows while letting Google's sign-in popup report back.

---

## ⚡ Supabase Cloud Database Setup

### Table Schema
To initialize or verify your table, run this SQL in your Supabase SQL Editor:

```sql
CREATE TABLE IF NOT EXISTS public.jobs (
    live_url text PRIMARY KEY,
    title text,
    company text,
    appeard_datetime text,
    disappeared_datetime text,
    local_txt_url text,
    salary text,
    remote_onsite text,
    employment_type text,
    deadline text,
    created_at timestamptz DEFAULT now()
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read" ON public.jobs FOR SELECT USING (true);
CREATE POLICY "Allow public update" ON public.jobs FOR UPDATE USING (true);
CREATE POLICY "Allow service key full access" ON public.jobs FOR ALL USING (true);
```

---

## 🧠 Multi-Tier Experience Level Detection Engine

NextRole classifies experience requirements using a **6-stage hierarchical decision engine** combining role title parsing, numerical regex patterns, age pattern filtering, and fresher phrase analysis:

```
                          [Job Posting]
                                │
                                ▼
   ┌──────────────────────────────────────────────────────────────┐
   │ Tier 1: Title Seniority Direct Detection                     │
   │ • "intern", "internship", "trainee", "apprentice" ──► Trainee│
   │ • "junior", "jr.", "associate", "entry level"    ──► Junior  │
   │ • "senior", "sr.", "lead", "principal", "manager"──► Senior  │
   └──────────────────────────────────────────────────────────────┘
                                │
                                ▼
   ┌──────────────────────────────────────────────────────────────┐
   │ Tier 2: Age Pattern Stripping                                │
   │ • Strips "Age: 22-32 years" and "18 to 32 years of age"      │
   │   to prevent age limits from being confused with experience! │
   └──────────────────────────────────────────────────────────────┘
                                │
                                ▼
   ┌──────────────────────────────────────────────────────────────┐
   │ Tier 3: Numerical Years of Experience Extraction             │
   │ • Extracts "X to Y years", "X+ years", "minimum X years"     │
   │   • min >= 5 yrs or max >= 6 yrs               ──► Senior    │
   │   • max <= 2 yrs (e.g. 0-2 yrs, 1-2 yrs)       ──► Junior    │
   │   • 2 to 5 yrs                                 ──► Mid Level │
   └──────────────────────────────────────────────────────────────┘
                                │
                                ▼
   ┌──────────────────────────────────────────────────────────────┐
   │ Tier 4: Fresher / Zero-Experience Phrase Detection           │
   │ • "no prior experience needed", "freshers are welcome",      │
   │   "fresh graduates encouraged", "0-1 year"     ──► Junior    │
   └──────────────────────────────────────────────────────────────┘
                                │
                                ▼
   ┌──────────────────────────────────────────────────────────────┐
   │ Tier 5: Title Keyword Resolution                             │
   │ • Resolves any remaining title senior/junior designations    │
   └──────────────────────────────────────────────────────────────┘
                                │
                                ▼
   ┌──────────────────────────────────────────────────────────────┐
   │ Tier 6: Industry Standard Default                            │
   │ • Unspecified developer openings default to    ──► Mid Level │
   └──────────────────────────────────────────────────────────────┘
```

---

## 🤝 UI Verification & Showcase

- **Light Theme Showcase**: [`showcase/01_full_dashboard_light.png`](showcase/01_full_dashboard_light.png)
- **Dark Theme Showcase**: [`showcase/06_full_dashboard_dark.png`](showcase/06_full_dashboard_dark.png)
- **Striped Rows & Colorised Companies**: [`showcase/test_table_striped_colorised.png`](showcase/test_table_striped_colorised.png)
- **2x More Hover Zoom on Company Cards**: [`showcase/test_user_hover_zoom.png`](showcase/test_user_hover_zoom.png)
- **Targeted JD Drawer with Auto Search**: [`showcase/test_drawer_ostad_autosearch.png`](showcase/test_drawer_ostad_autosearch.png)

---

## 📄 License

MIT License. Engineered with pride for developers and job seekers everywhere.

---

<p align="center">ভালোবাসা অবিরাম - NEHAL 💖</p>
