# HabitFlow — Architecture Audit

### Note on the Frontend

The frontend is **Vanilla JS SPA**, not Next.js. This is an important distinction for your thesis — it's a deliberate architectural decision (see ADR-07 below).

---

## Component Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                          CLIENT LAYER                               │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                   Browser (PWA)                             │   │
│  │                                                             │   │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌───────────┐  │   │
│  │  │  app.js  │  │  api.js  │  │  icons.js│  │sw-register│  │   │
│  │  │ (router/ │→ │  (fetch  │  │  (SVG    │  │    .js    │  │   │
│  │  │  UI state│  │  wrapper)│  │  assets) │  │           │  │   │
│  │  └──────────┘  └────┬─────┘  └──────────┘  └─────┬─────┘  │   │
│  │                     │                             │         │   │
│  │  ┌──────────────────────────────────────────────────────┐  │   │
│  │  │               localStorage                           │  │   │
│  │  │   hf_access_token  │  hf_user (JSON)               │  │   │
│  │  └──────────────────────────────────────────────────────┘  │   │
│  │                                             │               │   │
│  │  ┌──────────────────────────────────────────────────────┐  │   │
│  │  │              Service Worker (sw.js)                  │  │   │
│  │  │  Cache-first serving │ Push handler │ IndexedDB read │  │   │
│  │  └──────────────────────────────────────────────────────┘  │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────┬───────────────────────────────────────┘
                              │  HTTPS  Bearer JWT
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         BACKEND LAYER (Railway / Docker)            │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    Middleware Chain (Gin)                    │   │
│  │  SecurityHeaders → CORS → RateLimit → RequestHardening      │   │
│  │                        → AuthMiddleware (protected routes)   │   │
│  └──────────────────────────────┬──────────────────────────────┘   │
│                                 │                                   │
│  ┌──────────────────────────────▼──────────────────────────────┐   │
│  │                      Handler Layer                          │   │
│  │  AuthHandler  HabitHandler  CheckinHandler  ReportHandler   │   │
│  │  PushHandler  HealthHandler                                 │   │
│  └──────────────────────────────┬──────────────────────────────┘   │
│                                 │  (dependency injection)          │
│  ┌──────────────────────────────▼──────────────────────────────┐   │
│  │                      Service Layer                          │   │
│  │                                                             │   │
│  │  AuthService    HabitService   StreakService  ScoreService  │   │
│  │  InsightService ReportService  PushService    DailyReport   │   │
│  └──────────────────────────────┬──────────────────────────────┘   │
│                                 │  (GORM ORM)                      │
│  ┌──────────────────────────────▼──────────────────────────────┐   │
│  │                      Data Models                            │   │
│  │  User  Habit  HabitLog  Streak  RefreshToken  PushSub       │   │
│  └──────────────────────────────┬──────────────────────────────┘   │
│                                 │                                   │
│  ┌──────────────────────────────▼──────────────────────────────┐   │
│  │               Scheduler (gocron)                            │   │
│  │   Every 1min: habit reminders  │  Mon 08:00 WIB: weekly     │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────┬───────────────────────────────────────┘
                              │  GORM / TCP
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     DATA LAYER (Supabase)                          │
│                                                                     │
│   users ──< habits ──< habit_logs                                  │
│                  └──── streaks (denormalized counters)             │
│   users ──< refresh_tokens (revocation log)                        │
│   users ──< push_subscriptions (VAPID endpoints)                   │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│              WEB PUSH DELIVERY (External)                          │
│         Browser Push Service (FCM / Mozilla etc.)                  │
│         ← Triggered by Scheduler via webpush-go + VAPID            │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Architectural Decisions for Thesis Defense

### ADR-01 — Go + Gin over Node.js/Python frameworks

**Decision:** Use Go with Gin as the HTTP layer.

**Rationale:**
- Go's goroutine model handles concurrent habit reminder polling (every 1 min across all users) with minimal memory overhead vs. thread-per-request models.
- Single statically-linked binary simplifies Docker deployment (Alpine image ~40MB).

**Trade-off:** Smaller ecosystem for rapid prototyping vs. Node/Python; compensated by Go's strong stdlib.

**Thesis angle:** Justify by citing goroutine concurrency model vs. OS threads, and the scheduler's polling requirement.

---

### ADR-02 — Streak Denormalization

**Decision:** Store `current_streak` and `longest_streak` in a separate `Streak` table rather than computing from `HabitLog` on every read.

**Rationale:**
- Avoids full table scan of `habit_logs` on every dashboard load.
- Read path becomes O(1) JOIN; write path (check-in) pays the update cost once.

**Trade-off:** Requires careful transactional consistency — a failed streak update without rolling back the `HabitLog` insert would leave data inconsistent. Mitigated with `SELECT FOR UPDATE` row locking inside a single transaction.

**Thesis angle:** Classic normalization vs. performance trade-off; cite OLTP read-heavy workload justification.

---

### ADR-03 — JWT Access + DB-Backed Refresh Token (Hybrid Auth)

**Decision:** Stateless access tokens (JWT) + stateful refresh tokens stored in PostgreSQL.

**Rationale:**
- Pure stateless JWT cannot support logout/revocation (token lives until expiry).
- Pure session-based auth requires DB hit on every request.
- Hybrid: fast validation via JWT signature on access token; revocability via DB-checked refresh token rotation.

**Trade-off:** DB dependency for refresh operations; mitigated by keeping access token TTL short.

**Thesis angle:** Security vs. scalability tension in stateless vs. stateful auth; compare with OAuth2 patterns.

---

### ADR-04 — Transactional Check-in with SELECT FOR UPDATE

**Decision:** The check-in and undo flows run inside a single DB transaction with a row-level lock on the `Streak` record.

**Rationale:**
- Without the lock, two concurrent requests (e.g., double-tap on mobile) could both pass the "already checked in?" guard and create duplicate `HabitLog` entries.
- `SELECT FOR UPDATE` serializes writes to the same streak row.

**Trade-off:** Serialized writes reduce throughput on the check-in endpoint; acceptable because check-ins per habit are at most once per user per day.

**Thesis angle:** Demonstrates understanding of ACID properties and race condition prevention in concurrent systems.

---

### ADR-05 — Scheduler as In-Process Goroutine (not a separate service)

**Decision:** Use `gocron` embedded in the same Go process rather than a separate worker service or cron job (e.g., Kubernetes CronJob, Celery).

**Rationale:**
- Single-process simplicity — no inter-service communication, no message broker.
- Railway deployment targets a single container; splitting would require a second service + coordination.

**Trade-off:** If the server restarts, in-flight scheduled jobs are lost (acceptable: reminder sends are best-effort, not financial transactions). Also means horizontal scaling would trigger duplicate notifications — mitigated by single-instance deployment.

**Thesis angle:** Monolith vs. microservice trade-off; cite deployment simplicity vs. scalability ceiling.

---

### ADR-06 — Batch Queries to Prevent N+1 on `/habits/today`

**Decision:** The "today's habits" endpoint issues 3 fixed queries (habits, today's logs, streaks) regardless of habit count, not 1 query per habit.

**Rationale:**
- N+1 pattern would issue `1 + N*2` queries for N habits (one per log + one per streak).
- Batch: fetch all habits → fetch all logs for today → fetch all streaks → join in Go memory.

**Trade-off:** Slightly more complex service code; worth it to avoid latency growth linear with habit count.

**Thesis angle:** ORM lazy-loading pitfall; demonstrates query optimization awareness.

---

### ADR-07 — Vanilla JS SPA over React/Next.js

**Decision:** Build the frontend as a plain JavaScript SPA with no framework.

**Rationale:**
- Minimal bundle size (no framework JS overhead) → faster PWA load on slow mobile connections.
- PWA offline capability through Service Worker is framework-agnostic; no SSR/hydration complexity.
- Habit tracker UI is not component-graph-heavy — simpler imperative DOM updates suffice.

**Trade-off:** No reactivity primitives (must manually update DOM), no component reusability patterns, harder to scale UI if features grow significantly.

**Thesis angle:** Progressive enhancement philosophy; cite Lighthouse performance score impact of bundle size.

---

### ADR-08 — Dual Token Storage (localStorage + IndexedDB)

**Decision:** Access token stored in `localStorage` for the app and mirrored to IndexedDB for Service Worker access.

**Rationale:**
- Service Workers run in a separate thread with no access to `localStorage` (Web API restriction).
- IndexedDB is accessible from both the main thread and Service Worker.
- Needed so the SW can attach auth tokens when making background sync or push-triggered API calls.

**Trade-off:** `localStorage` is synchronous and vulnerable to XSS token theft — partially mitigated by strict CSP headers (`script-src 'self'`). HttpOnly cookies would be more secure but complicate cross-origin CORS with credentials.

**Thesis angle:** Web security model constraints; compare HttpOnly cookie vs. token-in-storage approaches.

---

### ADR-09 — Timezone Hard-Coded to Asia/Jakarta (WIB)

**Decision:** All time calculations (streak resets, reminder matching, weekly report scheduling) use `Asia/Jakarta` (UTC+7), not UTC or user-local time.

**Rationale:**
- Target user base is Indonesian; simplifies "did they check in today?" logic — no per-user timezone column needed.
- Avoids DST bugs (WIB has no DST).

**Trade-off:** App is not globally usable without schema changes (adding `timezone` column to users).

**Thesis angle:** Internationalization scope decision; cite MVP trade-off and how to extend for multi-region.

---

## Summary Table

| ADR | Category | Decision | Key Trade-off |
|-----|----------|----------|---------------|
| 01 | Runtime | Go + Gin | Ecosystem size vs. concurrency |
| 02 | Data | Streak denormalization | Consistency complexity vs. read speed |
| 03 | Security | Hybrid JWT + DB refresh | Scalability vs. revocability |
| 04 | Concurrency | SELECT FOR UPDATE | Write throughput vs. correctness |
| 05 | Deployment | In-process scheduler | Simplicity vs. horizontal scale |
| 06 | Performance | Batch queries | Code complexity vs. N+1 avoidance |
| 07 | Frontend | Vanilla JS SPA | Scalability vs. bundle size |
| 08 | Security | localStorage + IndexedDB | DX vs. XSS exposure |
| 09 | I18n | Hardcoded WIB timezone | Simplicity vs. global use |
