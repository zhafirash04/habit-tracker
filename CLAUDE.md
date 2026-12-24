# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Agent skills

### Issue tracker

Issues live as GitHub issues in this repo's GitHub Issues (uses the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context layout (one `CONTEXT.md` + `docs/adr/` at the repo root). See `docs/agents/domain.md`.

## Commands

### Backend (Go)

```bash
go run cmd/server/main.go              # Run development server (localhost:8080)
go run cmd/generate-vapid/main.go      # Generate VAPID keys for Web Push
go test ./... -v -count=1              # Run all unit, service, handler, and security tests
go test ./internal/services/... -v    # Run service tests only
go test ./internal/handlers/... -v    # Run handler tests only
go test ./internal/tests/... -v       # Run security & integration tests
go test -run TestName ./...            # Run a single test by name
```

### Frontend (CSS)

```bash
npm run build:css    # Compile Tailwind CSS (minified output via @tailwindcss/cli)
npm run watch:css    # Watch and rebuild Tailwind CSS on change
```

### Docker

```bash
docker build -t habitflow .    # Multi-stage Alpine build (~40MB runtime)
```

## Architecture

### Stack

- **Backend:** Go 1.25+ (Gin framework), PostgreSQL via GORM, JWT auth, gocron scheduler, Web Push (webpush-go)
- **Frontend:** Vanilla JS SPA (client-side routing, no heavy framework), Tailwind CSS 4.2, PWA with Service Worker
- **Deployment:** Railway (backend Docker container), GitHub Pages (landing page from `/docs`)
- **Database:** Supabase (PostgreSQL managed instance)
- **Test DB:** SQLite in-memory (via `glebarez/sqlite`)

### Backend Layer Structure

```text
Handler (HTTP binding/validation)
  → Service (business logic, transactions, locking)
    → GORM (PostgreSQL)
```

All handlers receive dependencies injected (services passed as struct fields). All API responses follow `{success, message, data}` JSON structure.

### Key Domain Logic

**Check-in transaction** (`internal/services/streak_service.go`):

1. Verify habit ownership + active status
2. Prevent double check-in for today
3. Create `HabitLog` record
4. Lock `Streak` row (`SELECT FOR UPDATE`) to prevent race conditions
5. Calculate streak: continue if LastDoneDate=yesterday, reset if gap, skip if already today
6. Update `longest_streak` if exceeded

**Undo check-in** recalculates streak from scratch by counting consecutive done dates backwards.

**Streak denormalization:** Current/longest streaks are stored in the `Streak` table for O(1) reads, not calculated on the fly.

**N+1 prevention:** `GET /habits/today` uses 3 batch queries instead of per-habit queries.

### Authentication & Sessions

- Access token: JWT with `{user_id, email, type: "access"}`, configurable expiry
- Refresh token: Stored in DB (`RefreshToken` table) to support revocation and rotation
- Protected routes extract `user_id` from JWT claims via `AuthMiddleware`, inject into Gin context
- Demo account for verification: `demo@habitflow.app` / `demo1234`

### Scheduler (`internal/scheduler/scheduler.go`)

- **Habit reminders:** Every 1 minute — checks active habits with `notify_time` matching current WIB time (HH:MM), sends push if not checked in today
- **Weekly reports:** Every Monday at 08:00 WIB
- **Timezone:** Configurable via `APP_TIMEZONE` (default `Asia/Jakarta`, WIB = UTC+7); scheduler cron for weekly reports is `0 1 * * 1` UTC = 08:00 WIB.

### Frontend SPA & Design System (`web/`)

- Single entry point: `web/index.html`
- Client-side routing & UI rendering in `web/js/app.js`
- API client in `web/js/api.js` (fetch wrapper with token management and auto-refresh on 401)
- Auth storage: `hf_access_token` and `hf_user` in `localStorage`; mirrored to IndexedDB (`habitflow_auth.tokens`) for Service Worker access
- Service Worker (`web/sw.js`): offline caching + Web Push notification handler
- **Design System:** Neobrutalism (light-only). Tailwind v4 CSS-first tokens in `web/css/tailwind-input.css` (`@theme`), component classes in `web/css/app.css`. Palette: page `#FFFDF5`, surface `#FFFFFF`, borders `2px`/`3px solid #000`, hard shadows `4px 4px 0 #000` (no blur/gradient/glow), small radii. Brand teal `#2ec2b3` (ink on teal `#00201d`), accents yellow `#FFD02F` / pink `#FF6B9D` / purple `#C5A3FF` / cyan `#38bdf8`. Typography: Space Grotesk (body) + Archivo Black (display). Readable ink tokens (`--color-primary-dark`, `--color-ink*`) exist for text on light surfaces.
- **CSS build:** `@import "tailwindcss" source(none)` disables project-wide scanning; `@source` lists `web/index.html` and `web/js/**/*.js` only, so design references (`stitch-screen-*.html`, `graphify-out/`) never leak into the build.
- Navigation: 5-slot bottom pill capsule on mobile with elevated center `+` action; desktop left sidebar

### Data Models

| Model | Key Fields |
| --- | --- |
| `User` | ID, Name, Email, PasswordHash |
| `Habit` | UserID, Name, Category, NotifyTime (HH:MM), IsActive |
| `HabitLog` | HabitID, Date, IsDone, Note, CompletedAt |
| `Streak` | HabitID, CurrentStreak, LongestStreak, LastDoneDate |
| `RefreshToken` | Token, UserID, ExpiresAt (for revocation) |
| `PushSubscription` | UserID, Endpoint, P256DH, Auth |

### API Route Groups

- `POST /api/v1/auth/*` — Public (login rate-limited)
- `GET|POST|PUT|DELETE /api/v1/habits/*` — Protected (JWT required)
- `GET /api/v1/reports/*` — Protected
- `GET|POST|DELETE /api/v1/push/*` — Protected
- `GET /api/v1/health` — Public (liveness and security self-check)

### Environment Variables

See `.env.example`. Required: `DATABASE_URL`, `JWT_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CORS_ALLOWED_ORIGINS`. Optional: `PORT` (default 8080), `APP_ENV`, `APP_TIMEZONE`, `MAX_BODY_BYTES`, `TRUSTED_PROXIES`.
