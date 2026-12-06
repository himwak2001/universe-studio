# Universe Studio

A personal creative studio and public reading platform for building, organizing, and publishing an original fictional universe.

## Architecture Overview

- **Frontend:** Vanilla HTML5, CSS3, ES6+ JavaScript Modules (zero framework, zero build step)
- **Backend / Auth / DB / Storage:** Supabase (PostgreSQL + Row Level Security + Auth + Storage)
- **Hosting & CI/CD:** GitHub Pages via GitHub Actions

## Project Structure

- `index.html` — Public Universe landing page
- `auth/` — Login, password reset request, and recovery completion pages
- `studio/` — Authenticated Private Studio workspace
- `css/` — Design system tokens (`tokens.css`), base styles (`base.css`), components (`components.css`), and Studio layout (`studio.css`)
- `js/` — Configuration (`config.js`), services (`supabase.js`, `auth.js`), utilities (`dom.js`, `modals.js`), and page controllers
- `supabase/migrations/` — Version-controlled PostgreSQL schema, public views, and RLS policies
- `.github/workflows/deploy.yml` — Static deployment workflow for GitHub Pages

## Local Development

Because this project uses native ES Modules (`<script type="module">`), serve it over HTTP rather than opening files directly with `file://`:

```powershell
npx serve .
```

Then open the URL printed in your terminal (typically `http://localhost:3000`).

## Security Rules

- **Never** commit `service_role` keys, database passwords, or `.env` files.
- Only the Supabase **publishable / anon key** is used in client-side `js/config.js`.
- All private data protection is enforced in PostgreSQL via Row Level Security (RLS) and restricted `public_*` views.

## Current Status

- **Phase 1 (Done):** Repository, design system, subpath-safe routing, GitHub Pages deployment, PostgreSQL schema (8 tables, RLS, 7 `public_*` views).
- **Phase 2 (Done):** Authentication, protected Studio route guard, password reset, and live RLS verification.
- **Phase 3 (Done):** Core Studio — Dashboard KPIs, Universe CRUD/archiving, Story Library, Season management, and Episode creation/ordering.
- **Phase 4 (Done):** Split-screen Markdown Episode Editor (CodeMirror 5), sanitized live preview (`marked` + `DOMPurify`), autosave, revision history/restore, and explicit publication workflow.
- **Phase 5 (Active):** Lore & Continuity Studio — Character profiles, Mystery & Clue registry (with unrevealed meaning protection), and cross-story Universe Connections.
