# Universe Studio

A personal creative studio and public reading platform for building, organizing, and publishing an original fictional universe.

## Architecture Overview

- **Frontend:** Vanilla HTML5, CSS3, ES6+ JavaScript Modules (zero frontend framework, zero build step)
- **Backend / Auth / DB:** Supabase (PostgreSQL + Row Level Security + Auth)
- **Markdown & Security:** CodeMirror 5 (`5.65.18`), `marked@15`, `DOMPurify@3`
- **Hosting & CI/CD:** GitHub Pages via GitHub Actions (`.github/workflows/deploy.yml`)

## Application Routes

### Public Universe Website (Read-Only via `public_*` views)
- `index.html` — Public Homepage, Published Universes, and Story Library
- `story.html?id=<uuid>` — Story Details, Published Seasons, Episode Index & Story Connections
- `episode.html?id=<uuid>` — Distraction-free Markdown Episode Reader with Previous/Next navigation
- `characters.html` — Published Character Profiles
- `lore.html` — Published Universe Lore, World Rules, Mystery/Clue Archive & Public Connections

### Authentication
- `auth/login.html` — Sign In, Forgot Password, and Initial Owner Account setup
- `auth/reset-password.html` — Password Recovery completion

### Private Studio (Authenticated via `requireAuth()`)
- `studio/index.html` — Studio Dashboard (KPIs, Quick Actions, Recent Edits, Live RLS Diagnostics)
- `studio/universes.html` — Universe CRUD, Archiving, World Rules & Private Notes
- `studio/stories.html` — Story Library, Season Management & Episode Ordering
- `studio/editor.html` — Split-screen Markdown Episode Editor, Live Sanitized Preview, Autosave, Revision History & Publish Workflow
- `studio/characters.html` — Character Roster, Appearances, Associated Stories & Private Notes
- `studio/clues.html` — Mystery & Clue Registry (`CLUE-001`, Reveal Status, Protected Actual Meaning)
- `studio/connections.html` — Cross-Story Universe Connections & Private Explanations

## Security Architecture

1. **Row Level Security & Privilege Hardening (`supabase/migrations/001_initial_schema.sql`):**
   - All 8 base tables (`universes`, `stories`, `seasons`, `episodes`, `story_revisions`, `characters`, `clues`, `universe_connections`) have RLS enabled and `REVOKE ALL ... FROM anon`.
   - Authenticated owners can access/modify only rows where `owner_id = auth.uid()` (with parent ownership checks).
   - Anonymous visitors and public pages query **only** the 7 `public_*` database views, which omit `private_notes`, `continuity_notes`, `intended_revelation`, `private_explanation`, and unrevealed `actual_meaning`.
2. **XSS Prevention:** All Markdown rendered via `js/utils/markdown.js` passes through `DOMPurify` before DOM insertion.
3. **Subpath & Open-Redirect Safety:** `js/config.js` resolves internal URLs via `import.meta.url` (`appUrl()`), and `getSafeNextUrl()` validates `?next=` redirects to stay within the application origin and base path.

## Local Development

Serve the repository over HTTP (required for ES Modules). `serve.json` keeps `.html` extensions intact so query parameters (`?id=...`) are preserved:

```powershell
npx serve .
```

*(Alternative: `npx http-server . -p 3000 -c-1`)*

## Project Status

- **Phases 1–7 Complete:** Foundation, Auth & RLS Verification, Core Studio, Markdown Editor & Revisions, Characters/Clues/Connections, Public Universe Website, and Quality/Accessibility/Documentation.
