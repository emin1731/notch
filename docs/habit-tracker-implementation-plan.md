# Habit Tracker — MVP Implementation Plan

**Stack:** Vite + React (client) · NestJS (server) · PostgreSQL + Prisma · pnpm + Turborepo monorepo
**Scope:** Core product only. No AI features in this version.
**Audience:** Internal tool for personal use (one user, possibly a few invited ones). Served at `https://notch.emindabakhov.com`.

---

## Table of contents

1. [Product scope](#1-product-scope)
2. [Product rules (source of truth)](#2-product-rules-source-of-truth)
3. [Architecture and tech stack](#3-architecture-and-tech-stack)
4. [Monorepo structure](#4-monorepo-structure)
5. [Data model](#5-data-model)
6. [Backend (NestJS)](#6-backend-nestjs)
7. [Frontend (Vite + React)](#7-frontend-vite--react)
8. [Shared package](#8-shared-package)
9. [Dates, timezones and weeks](#9-dates-timezones-and-weeks)
10. [Security](#10-security)
11. [Testing strategy](#11-testing-strategy)
12. [DevOps and environments](#12-devops-and-environments)
13. [Delivery phases](#13-delivery-phases)
14. [Tone and copy guide](#14-tone-and-copy-guide)
15. [Out of scope and future work](#15-out-of-scope-and-future-work)

---

## 1. Product scope

### 1.1 In scope (MVP)

| Area | Features |
|---|---|
| Accounts | Invite-only registration (username + password), log in, log out, log out everywhere, timezone, profile, change password, delete account |
| Onboarding | Pick cores (presets + custom), add first habits |
| Structure | Cores → Habits; every habit belongs to one core |
| Habits | Three types (toggle, count, duration); three schedules (daily or every N days, specific days, X times per week); time-of-day grouping; archive/delete; reorder |
| Logging | One-click toggle, +/− counter, duration timer or manual minutes; partial progress; backfill up to 7 days |
| Today screen | A note for the day, habits grouped by time of day, progress per habit, daily completion %, weekly quota for times-per-week habits, streaks; a week card (every habit × Mon–Sun as marks) and this month's open to-dos |
| Logs | A month view: one row per day, one column per habit as marks, plus the day's note; marks in the backfill window are editable; the month's to-do list beside it |
| Notes and to-dos | One line of note per day, on any date; a checklist per calendar month (up to 50 items, no carry-over) |
| Stats | Overall and per-core completion, daily completion, top streaks, per-habit heatmap and totals |
| Tone | "Firm but friendly" copy throughout |

### 1.2 Explicitly not in this version

AI prioritization, AI accountability chat, conversational logging, automatic audits, mobile apps, notifications/reminders, social features, payments, email (no addresses, no password reset by email, no verification), public sign-up. See [section 15](#15-out-of-scope-and-future-work).

---

## 2. Product rules (source of truth)

This section defines behaviour. Backend logic, frontend UI and tests should all be derived from it.

### 2.1 Hierarchy

```
User
 └── Core (life area: Health, Career, Mind…)
      └── Habit
```

- Every **habit belongs to exactly one core**.
- A **core** has a name, color and icon. Cores can be reordered and archived.

### 2.2 Habit types

| Type | What the user logs | Stored `value` | Stored `targetValue` | Example |
|---|---|---|---|---|
| `TOGGLE` | Done / not done | `0` or `1` | always `1` | Cold shower |
| `COUNT` | A number of units | integer units | integer units | Read 20 pages |
| `DURATION` | Time spent | seconds | seconds | Meditate 10 min |

- `COUNT` habits have a free-text `unit` ("pages", "reps", "glasses").
- `DURATION` is stored in **seconds** but always shown and edited in minutes (and hours when ≥ 60 min).
- Values may exceed the target. Overachievement is shown ("25 / 20 pages") but progress caps at 100%.

### 2.3 Schedules

| Schedule | Meaning | Fields |
|---|---|---|
| `DAILY` | Every day, or every N days | `intervalDays`: 1–30 (1 = every day, the default) |
| `SPECIFIC_DAYS` | Only on chosen weekdays | `daysOfWeek`: ISO numbers, Mon = 1 … Sun = 7 |
| `TIMES_PER_WEEK` | Any N days per week | `timesPerWeek`: 1–7 |

**Time of day** (`MORNING`, `AFTERNOON`, `EVENING`, `ANYTIME`) is used only for grouping on the Today screen. It is the "custom timeline". It has no effect on logic.

A habit has a `startDate`: the local today by default, up to 6 days back (the backfill window, so days already done this week can be logged), or a later date. It is never scheduled before that date, and it can't be changed afterwards.

A `DAILY` habit with an interval of N is due on its start date, then every N days (every 2 days from Monday: Monday, Wednesday, Friday, Sunday, Tuesday…). With N = 1 it's due every day.

**Editing a schedule.** The habit type and the schedule type are fixed: to change either, create a new habit. The interval of a `DAILY` habit, the weekdays of a `SPECIFIC_DAYS` habit and the quota of a `TIMES_PER_WEEK` habit can be edited. Like target edits, each edit is recorded as a `TargetChange` (field `INTERVAL_DAYS`, `DAYS_OF_WEEK` as a bitmask, Mon = 1 … Sun = 64, or `TIMES_PER_WEEK`) effective from the local today, so history is read with `scheduleOn(date)` / `targetOn(date)` and past weeks keep the schedule they had. Several edits on one day fold into one change, which is removed if the value goes back to where it was. A new interval counts from the day it takes effect: that day is due, then every N days after it. Days before it keep the old rhythm. An interval edited before the habit has started counts from its start date. `scheduleOn` returns the interval together with the day it started (`intervalFrom`).

### 2.4 Logging

- One log per habit per local calendar date (`unique(habitId, date)`). A write that leaves the value at `0` deletes the log, so "has a log" always means "did something".
- Values are capped per type: toggle 1, count 100 000, duration 24 h. An archived habit can't be logged (`409 HABIT_ARCHIVED`).
- `TOGGLE`: tapping flips between `0` and `1`.
- `COUNT`: `+` / `−` buttons and direct number entry. Floor is `0`.
- `DURATION`: start/stop timer that adds elapsed time, or manual minutes entry. Both add to the day's value. Manual entry can also overwrite the value.
- Each log stores `targetSnapshot`: the habit's target at the moment the log was first created. A later target change never alters old logs.
- **Hit:** a log is a *hit* when `value >= targetSnapshot`.
- **Progress:** `min(value / targetSnapshot, 1)`.
- **Backfill:** logs can be created or edited for today and the previous 6 days, never for the future and never before `startDate`.
- **Logs on unscheduled days** (e.g. a Mon/Wed/Fri habit logged on Tuesday) are allowed and stored. They count as a "bonus" in stats and do not affect rates or streaks.

### 2.5 Completion rate (used by stats and streaks)

For one habit and one week (Monday–Sunday):

| Schedule | Occurrences | Hits | Weekly rate |
|---|---|---|---|
| `DAILY` | due days in the week (7 when the interval is 1) | hit days among due days | hits / occurrences |
| `SPECIFIC_DAYS` | number of chosen weekdays | hit days among chosen weekdays | hits / occurrences |
| `TIMES_PER_WEEK` | `timesPerWeek` | `min(hit days, timesPerWeek)` | hits / `timesPerWeek` |

A week with no due day (possible when the interval is over 7) has no rate.

For stats over arbitrary ranges, the same logic applies per day (`DAILY`, `SPECIFIC_DAYS`) or per week (`TIMES_PER_WEEK`).

### 2.6 Streaks

- **`DAILY` / `SPECIFIC_DAYS`:** number of consecutive *scheduled* (due) days that were hits, counting back from today. Days between the due days of an every-N-days habit don't break it. If today is scheduled but not yet hit, counting starts from the previous scheduled day, so today doesn't break a streak until it's over.
- **`TIMES_PER_WEEK`:** number of consecutive weeks where hits ≥ `timesPerWeek`. The current week counts only once the quota is met, and an unfinished week doesn't break the streak.
- Each day's schedule is read from the change history (`scheduleOn`), so editing a habit's interval, weekdays or weekly quota doesn't rewrite past streaks.
- **Current streak** is computed on read, from the habit's full log history. **Longest streak** is stored on the habit and recomputed (in the same transaction) whenever a log for that habit changes.

### 2.7 Cores, archiving and deletion

| Action | Behaviour |
|---|---|
| Archive core | Confirmation dialog, then archives the core and all its active habits |
| Unarchive core | Restores the core only. Habits are restored individually |
| Unarchive or create a habit in an archived core | Refused with `409 CORE_ARCHIVED`: unarchive the core first |
| Delete core | Only allowed if it has no habits (including archived ones) |
| Archive habit | Hidden from Today, kept in stats history |
| Delete habit | Permanently deletes the habit, its logs and its target changes (confirmation required) |

### 2.8 Day notes

- One line per user per day (`unique(userId, date)`), on **any** date, past or future. Notes aren't logging: the backfill window doesn't apply, and they never count in stats or streaks.
- Text is trimmed, 1–200 characters (`NOTE_MAX_LENGTH`). Clearing a note deletes it.

### 2.9 Monthly to-dos

- A checklist per calendar month, kept in the order the items were added. Done items stay in place (struck through in the UI).
- Nothing carries over: an item belongs to its month for good, and an edit never moves it to another one.
- Titles are trimmed, 1–120 characters. At most 50 items a month (`LIMITS.todosPerMonth`); the 51st is refused with `400 VALIDATION_FAILED` ("At most 50 items a month", on `title`).
- Ticking an item twice keeps the first `doneAt`.

### 2.10 Marks

Logs and Today's week card show each habit's day as a **mark** (the habit page's "Last 14 days" list uses the same ones):

| Mark | Meaning |
|---|---|
| ✕ | Done (a hit) |
| ╱ | Partly: something logged, below the target |
| • | Missed: a due past day with nothing logged |
| dashed ○ | Still open today |
| ⊗ | Bonus: logged on a day that wasn't due |
| blank | Not due, not tracked (before the start date or after archiving), or still to come |

A times-per-week habit is never "missed" (or "still open"): its empty days are blank, since any day of the week can count.

---

## 3. Architecture and tech stack

```
┌──────────────────────────┐   HTTPS / JSON, same origin  ┌──────────────────────────┐
│  apps/web (Vite + React) │  ───────────────────────▶    │  apps/api (NestJS)       │
│  TanStack Query          │  ◀───────────────────────    │  REST controllers        │
│  React Router            │  SESSION cookie (HttpOnly)   │  Services + Prisma       │
│  Zustand (timer only)    │  X-XSRF-TOKEN header         │  serves the built SPA    │
└────────────┬─────────────┘                              └────────────┬─────────────┘
             │  imports                                              │  imports
             ▼                                                       ▼
        ┌──────────────────────── packages/shared ────────────────────────┐
        │ zod schemas · DTO types · enums · progress & streak logic      │
        │ schedule helpers · date/week helpers · LIMITS                  │
        └─────────────────────────────────────────────────────────────────┘
                                                                     │
                                                              ┌──────▼──────┐
                                                              │ PostgreSQL  │
                                                              └─────────────┘
```

### 3.1 Tooling

| Concern | Choice | Notes |
|---|---|---|
| Package manager | pnpm 12 workspaces | version pinned via `packageManager`; build scripts allow-listed in `pnpm-workspace.yaml` |
| Task runner | Turborepo | cached `build`, `lint`, `typecheck`, `test` |
| Language | TypeScript (strict) everywhere | |
| Lint / format | ESLint (flat config) + Prettier | shared in `packages/config` |
| Commit hooks | Husky + lint-staged | |
| Node | Node 26 LTS, pinned in `.nvmrc` and `engines` | |

### 3.2 Backend

| Concern | Choice |
|---|---|
| Framework | NestJS 12 (ESM-only; relative imports use `.js` extensions) |
| ORM / DB | Prisma 7 (`prisma-client` generator, `@prisma/adapter-pg`, connection URL in `prisma.config.ts`) + PostgreSQL 16 |
| Validation | zod 4 schemas from `packages/shared`, applied through a custom `ZodValidationPipe` (`@ZodBody` / `@ZodQuery`); `nestjs-zod` doesn't support NestJS 12 |
| Auth | Server-side sessions in Postgres (custom `Session` table + global guard, see [6.4](#64-authentication)), `cookie-parser`, `argon2` for password hashing |
| Rate limiting | `@nestjs/throttler` (login and register only) |
| Security headers | `helmet` |
| Static hosting | The API serves the built SPA from the same origin (`useStaticAssets` plus an `index.html` fallback, `src/web/serve-spa.ts`) |
| Dates | `luxon` (timezone-aware week and day math) |
| Config | `@nestjs/config` with zod-validated env |
| Logging | `nestjs-pino` |
| API docs | `@nestjs/swagger` at `/docs` (dev only) |
| Tests | Vitest (with `unplugin-swc` for decorator metadata) + Supertest; Testcontainers for Postgres in e2e |

### 3.3 Frontend

| Concern | Choice |
|---|---|
| Build | Vite 8 + React 19 + TypeScript 6 |
| Routing | React Router 8 (data router, `createBrowserRouter`; every page a lazy route chunk) |
| Server state | TanStack Query |
| Client state | Zustand (only for the duration timer and small UI state) |
| HTTP | `fetch` wrapper: same-origin cookies, CSRF header, global 401 handler |
| Forms | react-hook-form + `@hookform/resolvers/zod` (same schemas as the API) |
| UI | Tailwind CSS 4 + shadcn/ui (`radix-nova` style, Radix primitives via `radix-ui`, neutral base, CSS variables). Inter, self-hosted (`@fontsource-variable/inter`). Core accents as `--core-<color>` variables. Light/dark/system theme, applied before first paint by `public/theme.js` (external, so the CSP keeps `script-src 'self'`) |
| Icons | lucide-react |
| Charts | Recharts; heatmap as a custom CSS grid |
| Drag and drop | dnd-kit (reordering cores and habits) |
| Toasts | sonner |
| Dates | luxon (same helpers as the server, from `packages/shared`) |
| Tests | Vitest + React Testing Library + MSW 3; Playwright for e2e |

---

## 4. Monorepo structure

```
notch/
├── apps/
│   ├── api/                      # NestJS
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── config/           # env schema, config module
│   │   │   ├── prisma/           # PrismaModule, PrismaService
│   │   │   ├── common/           # guards, decorators, pipes, filters, interceptors
│   │   │   └── modules/
│   │   │       ├── auth/
│   │   │       ├── users/
│   │   │       ├── cores/
│   │   │       ├── habits/
│   │   │       ├── logs/
│   │   │       ├── today/
│   │   │       ├── stats/
│   │   │       ├── notes/
│   │   │       ├── todos/
│   │   │       └── calendar/
│   │   ├── scripts/              # CLI: create user, set password
│   │   └── test/                 # e2e tests
│   └── web/                      # Vite + React
│       ├── index.html
│       ├── src/
│       │   ├── main.tsx
│       │   ├── app/              # router, providers, layouts, route guards
│       │   ├── components/ui/    # shadcn components
│       │   ├── components/       # shared app components
│       │   ├── features/
│       │   │   ├── auth/
│       │   │   ├── onboarding/
│       │   │   ├── today/
│       │   │   ├── logs/
│       │   │   ├── calendar/         # marks, shared by Logs and Today's week card
│       │   │   ├── todos/
│       │   │   ├── cores/
│       │   │   ├── habits/
│       │   │   ├── stats/
│       │   │   └── settings/
│       │   ├── lib/              # api client, query keys, formatters
│       │   └── stores/           # zustand stores (timer)
│       └── e2e/                  # Playwright
├── packages/
│   ├── shared/                   # schemas, types, domain logic (see section 8)
│   └── config/                   # eslint, prettier, tsconfig bases
├── Dockerfile                    # one image: API + built SPA
├── docker-compose.yml            # postgres (local dev)
├── turbo.json
├── pnpm-workspace.yaml
├── package.json
└── .github/workflows/ci.yml
```

Each `features/<name>/` folder in the web app contains `api.ts` (query/mutation hooks), `components/`, and `pages/`.

Each `modules/<name>/` folder in the API contains `<name>.module.ts`, `<name>.controller.ts`, `<name>.service.ts`, and `*.spec.ts`.

---

## 5. Data model

### 5.1 Prisma schema

```prisma
generator client {
  provider     = "prisma-client"
  output       = "../src/generated/prisma"
  moduleFormat = "esm"
}

datasource db {
  provider = "postgresql"   // URL comes from prisma.config.ts (Prisma 7)
}

// Every DateTime below without @db.Date is an instant and carries @db.Timestamptz(3) in the real
// schema; the attribute is left out here to keep the listing readable.

enum HabitType    { TOGGLE COUNT DURATION }
enum ScheduleType { DAILY SPECIFIC_DAYS TIMES_PER_WEEK }
enum TimeOfDay    { MORNING AFTERNOON EVENING ANYTIME }
enum TargetField  { TARGET_VALUE TIMES_PER_WEEK DAYS_OF_WEEK INTERVAL_DAYS }   // DAYS_OF_WEEK values are bitmasks; INTERVAL_DAYS is a daily habit's N

model User {
  id             String    @id @default(uuid())
  username       String    @unique             // trimmed + lower-cased, ^[a-z0-9_.-]{3,50}$
  passwordHash   String                        // argon2id encoded string
  name           String?
  timezone       String    @default("UTC")   // IANA, e.g. "Asia/Baku"
  onboardedAt    DateTime?
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt

  cores          Core[]
  habits         Habit[]
  logs           HabitLog[]
  sessions       Session[]
  notes          DayNote[]
  todos          TodoItem[]
}

model Session {
  id         String   @id @default(uuid())
  tokenHash  String   @unique                  // SHA-256 of the cookie value; the raw token is never stored
  userId     String
  expiresAt  DateTime
  lastSeenAt DateTime @default(now())
  userAgent  String?
  createdAt  DateTime @default(now())
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([expiresAt])
}

model Core {
  id         String    @id @default(uuid())
  userId     String
  name       String
  color      String                       // token from a fixed palette, e.g. "emerald"
  icon       String                       // lucide icon name
  sortOrder  Int       @default(0)
  archivedAt DateTime?
  createdAt  DateTime  @default(now())
  updatedAt  DateTime  @updatedAt

  user       User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  habits     Habit[]

  @@index([userId, archivedAt])
}

model Habit {
  id                  String       @id @default(uuid())
  userId              String
  coreId              String
  name                String
  type                HabitType
  unit                String?                  // COUNT only
  targetValue         Int                      // TOGGLE = 1, COUNT = units, DURATION = seconds
  scheduleType        ScheduleType
  daysOfWeek          Int[]                    // SPECIFIC_DAYS only, ISO 1..7
  timesPerWeek        Int?                     // TIMES_PER_WEEK only
  intervalDays        Int?                     // DAILY only: every N days, 1..30 (1 = every day)
  timeOfDay           TimeOfDay    @default(ANYTIME)

  longestStreak       Int          @default(0)
  startDate           DateTime     @db.Date    // user-local date
  sortOrder           Int          @default(0)
  archivedAt          DateTime?
  createdAt           DateTime     @default(now())
  updatedAt           DateTime     @updatedAt

  user                User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  core                Core         @relation(fields: [coreId], references: [id], onDelete: NoAction)
  logs                HabitLog[]
  targetChanges       TargetChange[]

  @@index([userId, archivedAt])
  @@index([coreId])
}

model HabitLog {
  id             String   @id @default(uuid())
  habitId        String
  userId         String
  date           DateTime @db.Date            // user-local calendar date
  value          Int                          // TOGGLE 0/1, COUNT units, DURATION seconds
  targetSnapshot Int
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  habit          Habit    @relation(fields: [habitId], references: [id], onDelete: Cascade)
  user           User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([habitId, date])
  @@index([userId, date])
}

model TargetChange {                           // one row per edit of a habit's target or schedule
  id            String      @id @default(uuid())
  habitId       String
  field         TargetField
  fromValue     Int
  toValue       Int
  effectiveFrom DateTime    @db.Date            // the user-local day the edit was made
  createdAt     DateTime    @default(now())

  habit         Habit       @relation(fields: [habitId], references: [id], onDelete: Cascade)

  @@index([habitId, effectiveFrom])
}

model DayNote {                                // one line per user per day, on any date
  id         String   @id @default(uuid())
  userId     String
  date       DateTime @db.Date                 // user-local calendar date
  text       String                            // trimmed, 1–200 characters
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, date])
}

model TodoItem {                               // a monthly checklist item
  id         String    @id @default(uuid())
  userId     String
  month      DateTime  @db.Date                // the month's first day
  title      String                            // trimmed, 1–120 characters
  doneAt     DateTime?
  sortOrder  Int       @default(0)             // order added
  createdAt  DateTime  @default(now())
  updatedAt  DateTime  @updatedAt

  user       User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, month])
}
```

`DayNote` and `TodoItem` arrive together in the migration `20261230120000_notes_and_todos`.

### 5.2 Database-level rules not expressible in Prisma

Add these in a raw SQL migration:

```sql
ALTER TABLE "Habit" ADD CONSTRAINT habit_target_positive CHECK ("targetValue" >= 1);
ALTER TABLE "Habit" ADD CONSTRAINT habit_tpw_range
  CHECK ("timesPerWeek" IS NULL OR "timesPerWeek" BETWEEN 1 AND 7);
ALTER TABLE "Habit" ADD CONSTRAINT habit_interval_range
  CHECK ("intervalDays" IS NULL OR "intervalDays" BETWEEN 1 AND 30);
ALTER TABLE "HabitLog" ADD CONSTRAINT log_value_nonneg CHECK ("value" >= 0);
```

Cross-field rules are enforced by the zod schemas and the service layer:

- `TOGGLE` ⇒ `targetValue = 1`
- `SPECIFIC_DAYS` ⇒ `daysOfWeek` is non-empty
- `TIMES_PER_WEEK` ⇒ `timesPerWeek` is set
- `DAILY` ⇒ `intervalDays` is set (1–30); other schedules ⇒ `intervalDays` is null

### 5.3 Date column convention

Instants are `DateTime @db.Timestamptz(3)`. `@db.Date` columns hold a **user-local calendar date**, not an instant. The API always sends and receives them as `"YYYY-MM-DD"` strings. Prisma returns them as `Date` objects at UTC midnight, so conversion happens in exactly one place, the shared helpers `toDateString()` and `fromDateString()`. Never call `new Date()` on these values in business logic.

---

## 6. Backend (NestJS)

### 6.1 Cross-cutting setup

- **Global prefix:** `/api/v1`.
- **Global guards:** `SessionGuard` (authentication) and `CsrfGuard` (unsafe methods), see [6.4](#64-authentication). Public routes are marked with `@Public()`.
- **`@CurrentUser()` decorator:** returns `{ id, username, timezone }`, loaded by `SessionGuard` together with the session in one query, so the timezone is always current.
- **Ownership:** every service method takes `userId` and scopes every query with `where: { userId }` (or via the parent's `userId`). A record owned by another user returns **404**, never 403, so ids can't be probed. A malformed id is a 404 too.
- **Validation:** `ZodValidationPipe` with schemas imported from `@notch/shared`.
- **Errors:** a global exception filter returns `{ statusCode, code, message, details? }`. `code` is a stable string the client can switch on, for example `CORE_NOT_FOUND`, `HABIT_NOT_FOUND`, `TODO_NOT_FOUND`, `CORE_ARCHIVED`, `BACKFILL_OUT_OF_RANGE`, `CORE_NOT_EMPTY`, `USERNAME_TAKEN`, `INVALID_CREDENTIALS`, `INVALID_INVITE_CODE`, `REGISTRATION_CLOSED`, `UNAUTHENTICATED`, `CSRF_INVALID`.
- **Transactions:** any operation touching more than one table uses `prisma.$transaction`. This includes: core archive plus its habits, log write plus longest-streak update, and a habit edit plus its target change.
- **Config:** env validated at boot by a zod schema. The app refuses to start if a value is missing.

### 6.2 Modules and responsibilities

| Module | Responsibility |
|---|---|
| `auth` | CSRF token, invite-only register, login, logout, log out everywhere, `SessionGuard`, `CsrfGuard`, expired-session cleanup |
| `users` | profile, timezone, password change, account deletion, onboarding flag |
| `cores` | CRUD, reorder, archive/unarchive with cascade |
| `habits` | CRUD, reorder, archive, target and schedule edits (each writes a TargetChange) |
| `logs` | upsert, increment, delete, backfill rules, longest-streak recompute |
| `today` | aggregated read model for the Today screen |
| `stats` | overview and per-habit statistics |
| `notes` | one note per day: upsert and delete (read through `calendar`) |
| `todos` | monthly to-dos: list, add, rename, tick, delete |
| `calendar` | habits day by day plus the notes for a date range (Logs' month, Today's week) |

### 6.3 REST API

All routes are under `/api/v1` and require auth unless marked public.

#### Auth

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/auth/csrf` | — | public; sets the `XSRF-TOKEN` cookie, returns 204 |
| POST | `/auth/register` | `{ username, password, inviteCode, name?, timezone }` | public; throttled; creates the user and starts a session, returns 201 + the user. `403 INVALID_INVITE_CODE`, `403 REGISTRATION_CLOSED`, `409 USERNAME_TAKEN` |
| POST | `/auth/login` | `{ username, password }` | public; throttled; starts a session, returns 200 + the user. `401 INVALID_CREDENTIALS` for a wrong username or password alike |
| GET | `/auth/me` | — | the current user (`id`, `username`, `name`, `timezone`, `onboardedAt`), or 401 |
| POST | `/auth/logout` | — | public, so an expired session can still clear its cookie; deletes the current session, clears the cookie, issues an anonymous CSRF token, returns 204 |
| POST | `/auth/logout-all` | — | deletes every session of the user, including the current one, clears the cookie, returns 204 |

#### Users

| Method | Path | Body | Notes |
|---|---|---|---|
| PATCH | `/me` | `{ name?, timezone? }` | at least one field; `name: null` clears it. A new timezone applies from the next request. Returns the user |
| POST | `/me/password` | `{ currentPassword, newPassword }` | deletes the user's other sessions, returns 204 |
| POST | `/me/onboarding/complete` | — | sets `onboardedAt` (once), returns the user |
| DELETE | `/me` | `{ password }` | hard delete via cascade, clears the cookie, returns 204 |

A wrong `currentPassword` or `password` returns **403** `INVALID_CREDENTIALS`, not 401: the session is still valid, and a 401 would make the SPA treat the user as logged out.

#### Cores

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/cores?includeArchived=` | — | ordered by `sortOrder`, with `counts` of non-archived habits |
| POST | `/cores` | `{ name, color, icon }` | |
| POST | `/cores/batch` | `{ cores: [...] }` | 1–20, appended in order, all or nothing; used by onboarding |
| PATCH | `/cores/:id` | `{ name?, color?, icon? }` | |
| PUT | `/cores/order` | `{ ids: string[] }` | the listed cores first, the rest after them in their current order; unknown id → 404; returns the list |
| POST | `/cores/:id/archive` | — | cascades to its active habits (same `archivedAt`) |
| POST | `/cores/:id/unarchive` | — | |
| DELETE | `/cores/:id` | — | `409 CORE_NOT_EMPTY` if it has habits, archived ones included |

#### Habits

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/habits?coreId=&includeArchived=` | — | |
| GET | `/habits/:id` | — | habit with current streak |
| POST | `/habits` | `CreateHabitDto` | `startDate = today (local)` unless given. `409 CORE_ARCHIVED` |
| PATCH | `/habits/:id` | `UpdateHabitDto` | changing `targetValue`, `timesPerWeek`, `daysOfWeek` or `intervalDays` writes a TargetChange effective from the local today (several edits on one day fold into one change, removed if the value goes back). `type`, `scheduleType` and `startDate` can't change (400). The merged habit is re-validated |
| PUT | `/habits/order` | `{ ids: string[] }` | |
| POST | `/habits/:id/archive` / `/unarchive` | — | |
| DELETE | `/habits/:id` | — | |

`CreateHabitDto`:

```ts
{
  coreId: string;
  name: string;                       // 1–80 chars
  type: 'TOGGLE' | 'COUNT' | 'DURATION';
  unit?: string;                      // COUNT only
  targetValue: number;                // COUNT units | DURATION seconds | ignored for TOGGLE
  scheduleType: 'DAILY' | 'SPECIFIC_DAYS' | 'TIMES_PER_WEEK';
  daysOfWeek?: number[];
  timesPerWeek?: number;
  intervalDays?: number;              // DAILY only, 1–30; defaults to 1
  timeOfDay?: 'MORNING' | 'AFTERNOON' | 'EVENING' | 'ANYTIME';
  startDate?: string;                 // "YYYY-MM-DD", at most 6 days back
}
```

#### Logs

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/habits/:id/logs?from=&to=` | — | |
| PUT | `/habits/:id/logs/:date` | `{ value }` | upsert (toggle, manual entry); `0` deletes the log |
| POST | `/habits/:id/logs/:date/increment` | `{ delta }` | counter buttons, timer stop; atomic `value = LEAST(GREATEST(value + delta, 0), cap)`; reaching `0` deletes the log |
| DELETE | `/habits/:id/logs/:date` | — | idempotent |

`GET` takes an optional `from`/`to` (at most 366 days; the default is the 30 days up to the local today). An invalid date or a `from` after `to` is a `400 VALIDATION_FAILED`. Every write returns 200 with the result below. A date outside the window is `400 BACKFILL_OUT_OF_RANGE` with `details: { earliest, latest }`.

Every log write runs these steps in order:

1. Lock the habit row (`SELECT … FOR UPDATE`), so writes to one habit run one at a time. Validate that the date is within `[today − 6, today]` in the user's timezone and on or after `startDate`. Otherwise return `BACKFILL_OUT_OF_RANGE`.
2. Upsert the log. `targetSnapshot` is set only on create, from the habit's target **effective on that date**, which may be an older target when backfilling across a change.
3. Recompute `longestStreak` for the habit in the same transaction.
4. Return `{ log | null, habitProgress, currentStreak, longestStreak }` so the client can reconcile its optimistic update. Streaks are as of the local today.

#### Today

| Method | Path | Notes |
|---|---|---|
| GET | `/today?date=YYYY-MM-DD` | `date` defaults to the local today; allowed range is today − 6 … today |

Response:

```ts
{
  date: string;
  dayProgress: number | null;        // avg progress of DAILY/SPECIFIC_DAYS habits due on `date`; null if none
  groups: Array<{                    // DAILY/SPECIFIC_DAYS habits due on `date`; empty groups left out
    timeOfDay: 'MORNING' | 'AFTERNOON' | 'EVENING' | 'ANYTIME';
    habits: TodayHabit[];
  }>;
  weeklyQuota: TodayHabit[];         // TIMES_PER_WEEK habits (only here, never in groups)
}

type TodayHabit = {
  id: string; name: string; type: HabitType; unit: string | null;
  scheduleType: ScheduleType; timeOfDay: TimeOfDay;
  core: { id: string; name: string; color: string; icon: string };
  target: number;                    // effective on `date`
  log: { value: number; targetSnapshot: number } | null;
  progress: number;                  // 0..1
  currentStreak: number;
  week?: { hits: number; quota: number };            // TIMES_PER_WEEK only
};
```

Everything is computed **as of `date`** (streaks and the week's hits), so browsing back shows each day as it was. The service loads the active habits that had started by `date` (with their core), their full log history up to `date`, and all their target changes, in **three queries**. It then computes everything in memory with the shared functions. There are no per-habit queries. At personal scale a full history is a few thousand rows per year; add a window only if profiling shows a need.

#### Stats

| Method | Path | Notes |
|---|---|---|
| GET | `/stats/overview?range=7d\|30d\|90d\|365d` | see below; `range` defaults to `30d` |
| GET | `/stats/habits/:id?range=` | see below; archived habits included |

**Rules** (the same as streaks):

- A range `Nd` is the N days ending today in the user's timezone, today included. A habit counts from its `startDate`, up to its archive date if archived: archived habits keep their history, deleted ones are gone.
- **Daily / specific days:** hits on due days ÷ due days, each day judged by the schedule it had then. A habit's last day (today, or its archive date) counts only once it's a hit.
- **Times per week:** every week the range touches counts as a whole week (the range is rounded out to Monday–Sunday), each `min(hit days, quota) ÷ quota`. The current week counts only once its quota is met.
- Bonus logs (on days the habit wasn't due) are shown but never counted.
- **Overall and per-core rates** are the average of the habits' rates (each habit counts equally); habits with nothing due in the range are skipped.

Overview response: `{ range, from, to, overallRate, daily: [{ date, rate }], cores: [{ coreId, name, color, icon, rate }], topStreaks: [{ habitId, name, currentStreak }] }`.

- `daily` covers daily and specific-day habits only (times-per-week habits have no daily obligation); `rate` is `null` on days with nothing due.
- `cores` lists every core with a habit in the range, archived cores included, in core order.
- `topStreaks` are the 5 best current streaks above 0 among active habits.

Per-habit response: `{ habitId, range, from, to, rate, hits, occurrences, currentStreak, longestStreak, totalValue, heatmap }`. `from`/`to` are the habit's window inside the range. `totalValue` sums everything logged (total minutes or pages), bonus logs included. `heatmap` is `[{ date, value, target, hit, scheduled }]` for every day of the window, each day's `target` read from the change history.

For the MVP, stats are computed on request from the full history, in three queries (habits, logs, target changes). With an index on `(userId, date)`, a year of data for ~20 habits is about 7k rows, which is fast. Add caching only if profiling shows a need.

The overview has no per-habit, day-by-day list: Logs and Today's week card read `/calendar` instead.

#### Notes

| Method | Path | Body | Notes |
|---|---|---|---|
| PUT | `/notes/:date` | `{ text }` | upsert, any date (past or future); text trimmed, 1–200 chars; returns 200 `DayNoteDto { date, text }` |
| DELETE | `/notes/:date` | — | 204; idempotent |

There is no list route: notes are read through `GET /calendar`. `:date` is validated by the same `DateParam` pipe as the log routes (a malformed date is a 400).

#### To-dos

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/todos?month=YYYY-MM` | — | the month's items in the order added, done ones included |
| POST | `/todos` | `{ month, title }` | 201; appended at the end. The 51st item of a month is `400 VALIDATION_FAILED` ("At most 50 items a month", on `title`) |
| PATCH | `/todos/:id` | `{ title?, done? }` | strict, at least one field; never moves the item to another month. Ticking again keeps the first `doneAt` |
| DELETE | `/todos/:id` | — | 204 |

`TodoDto`: `{ id, month, title, done, createdAt }`. Another user's or an unknown id is `404 TODO_NOT_FOUND`.

#### Calendar

| Method | Path | Notes |
|---|---|---|
| GET | `/calendar?from=&to=` | both required (`YYYY-MM-DD`), `from` ≤ `to`, at most 62 days (`CALENDAR_MAX_DAYS`); otherwise `400 VALIDATION_FAILED` |

Response: `{ from, to, habits: CalendarHabit[], notes: DayNoteDto[] }`, where `CalendarHabit` is `{ habitId, name, type, unit, scheduleType, startDate, archived, days: HeatmapDay[] }`.

- `habits` lists every habit active at some point in the range (started by `to`, not archived before `from`), in habit order. Archived ones are included and flagged; the client decides whether to show them.
- `days` come from the same heatmap builder as the per-habit stats, over the habit's window clipped to today, so future dates have no days. A range wholly in the future still lists its habits with empty `days`, so a future month on Logs keeps its columns.
- `notes` are the range's notes, oldest first.

### 6.4 Authentication

Server-side sessions in an `HttpOnly` cookie (no JWTs), the SPA and API on one origin, a CSRF token on every request that changes data, and invite-only registration. Modelled on the setup described in [auth.md](auth.md), ported from Spring Security to NestJS.

```
Browser (SPA)                         NestJS (same origin)                    Postgres
  │ GET  /api/v1/auth/csrf  ─────────▶ sets XSRF-TOKEN cookie
  │ POST /api/v1/auth/login            throttled, argon2 verify
  │   X-XSRF-TOKEN: <cookie value> ──▶ new random token ────────────────────▶ Session (tokenHash)
  │ ◀── Set-Cookie: SESSION=…; HttpOnly; Secure; SameSite=Lax
  │ GET  /api/v1/today (cookie sent automatically) ─▶ SessionGuard ─────────▶ Session ⋈ User → WHERE userId = ?
```

**Users and passwords**

- Usernames are trimmed and lower-cased before validation, storage and login, so they're case-insensitive. Allowed: `^[a-z0-9_.-]{3,50}$`. There is no email address.
- Passwords are 8–128 characters, hashed with argon2id. The encoded hash carries its own parameters, so `argon2.needsRehash()` on login allows upgrading them later.
- A wrong username and a wrong password give the same `401 INVALID_CREDENTIALS` ("Invalid username or password"). When the username doesn't exist, the server still verifies against a dummy hash so response timing doesn't reveal which usernames exist.

**Sessions**

- On login and register the server creates a random 256-bit token, stores its SHA-256 in `Session`, and sets the cookie `SESSION=<token>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=30 days`. `Secure` is switched off with `COOKIE_SECURE=false` in local dev.
- A fresh token is issued on every login, so a session id planted before login is never reused (session fixation).
- Sessions last 30 days. `SessionGuard` extends `expiresAt` (and refreshes the cookie's `Max-Age`) at most once a day, so an app in regular use stays logged in.
- Sessions survive restarts and redeploys because they live in Postgres.
- Expired rows are deleted lazily: on login, the user's expired sessions are removed.
- **Log out** deletes the session row. **Log out everywhere** and **password change** delete the user's other rows. **Account deletion** cascades.

**`SessionGuard`** (global; skipped for `@Public()` routes)

1. Read the `SESSION` cookie (`cookie-parser`), hash it, and load the session joined with its user in one query.
2. If the session is missing or expired, return `401 UNAUTHENTICATED`.
3. Attach `{ id, username, timezone }` to the request for `@CurrentUser()`.

**CSRF**

- `GET /auth/csrf` sets an `XSRF-TOKEN` cookie that JavaScript can read (`Secure; SameSite=Lax; Path=/`, not `HttpOnly`).
- The token is `nonce.HMAC(CSRF_SECRET, nonce + binding)`, where the binding is the SHA-256 of the `SESSION` cookie, or `"anon"` without one. It's bound to the current session and can't be planted from elsewhere, and checking it needs no database lookup. A token issued before login stops working after it.
- `CsrfGuard` (global) requires the `X-XSRF-TOKEN` header to equal the cookie and the signature to verify, on every POST, PUT, PATCH and DELETE, **including** login, register and logout. A failure returns `403 CSRF_INVALID` ("Invalid or missing CSRF token").
- The token is reissued on login, register, logout and whenever the session's expiry slides (a new `Set-Cookie` in the same response), so the client reads the cookie fresh before every request instead of caching it.

**Registration rules**

- The invite code comes from `INVITE_CODE` and is compared in constant time (`crypto.timingSafeEqual` on SHA-256 digests). A mismatch gives `403 INVALID_INVITE_CODE`.
- Registration closes once the user count reaches `MAX_USERS`, with `403 REGISTRATION_CLOSED`.
- A taken username gives `409 USERNAME_TAKEN` on the `username` field.
- Register starts a session straight away, just like login.

**Brute-force protection:** `@nestjs/throttler` on `POST /auth/login` and `POST /auth/register` only: 10 requests per minute per IP, then 429. `/auth/me` and `/auth/csrf` run on every page load and are not throttled. Express's `trust proxy` is set to the **number of proxies** in front of the app (`TRUST_PROXY=1`), so the client IP is the address the host's reverse proxy appended to `X-Forwarded-For`. With `true`, Express would take the left-most entry, which the client controls, and the throttle could be bypassed.

**Account recovery without email:** CLI scripts run on the server (or locally against the production database):

- `pnpm --filter @notch/api user:set-password <username>` prompts for a new password and deletes that user's sessions.
- `pnpm --filter @notch/api user:create <username> [--timezone=Asia/Baku] [--name=…]` creates a user without an invite code or the `MAX_USERS` check, which is useful for the first account.
- Both run from the build (`dist/cli/`), so run `pnpm --filter @notch/api build` first locally. The password is asked twice without echo, or read from the first line of stdin when piped.

**Authorization** is unchanged: there are no roles, every query is scoped by `userId`, and another user's record returns 404.

---

## 7. Frontend (Vite + React)

### 7.1 Routes

| Path | Page | Guard |
|---|---|---|
| `/login` | Log in | guest only |
| `/register` | Register with username, password and invite code (detects timezone via `Intl.DateTimeFormat().resolvedOptions().timeZone`) | guest only |
| `/onboarding` | Multi-step onboarding | auth, not onboarded |
| `/` → `/today` | Today | auth + onboarded |
| `/today?date=` | Today for a past date (backfill) | auth + onboarded |
| `/logs?month=YYYY-MM` | Logs: a month of marks, notes and to-dos (this month by default; a malformed month, or one outside the pager's range, redirects to this month) | auth + onboarded |
| `/cores` | Cores and their habits | auth + onboarded |
| `/habits/:habitId` | Habit detail and stats | auth + onboarded |
| `/habits/:habitId/edit` | Edit habit (the only habit form page; new habits are created in a dialog) | auth + onboarded |
| `/stats` | Stats overview | auth + onboarded |
| `/settings` | Profile, timezone, password, archived items, delete account | auth + onboarded |

**Layout:**

- **Desktop:** navigation with Today, Logs, Cores, Stats and Settings, plus a main content area.
- **Narrow screens:** a bottom tab bar. It's a web app, but people will open it on phones.
- **`RequireAuth`:** while auth is `loading` it renders nothing, so the login screen doesn't flash. When `anonymous` it redirects to `/login` with `state.from`, and after logging in the user returns to the page they asked for. The guest-only guard on `/login` and `/register` does that redirect as soon as `['me']` holds a user, and the link between the two pages carries `state.from` along.
- **`RequireOnboarded`:** redirects to `/onboarding` while `onboardedAt` is null.
- **`/habits/new`** doesn't exist as a page: it redirects to `/today`. A new habit is created in the habit dialog, see [7.5](#75-pages-in-detail).

### 7.2 API client and data fetching

- `lib/api-client.ts` wraps `fetch`:
  - It uses `credentials: "same-origin"` and relative `/api/v1/...` URLs. No token is ever stored in JavaScript; the `SESSION` cookie is `HttpOnly`.
  - On POST, PUT, PATCH and DELETE it reads the `XSRF-TOKEN` cookie **fresh on every request** and sends it as `X-XSRF-TOKEN`. If the cookie is missing, it first calls `GET /auth/csrf` (concurrent requests share that call). A `403 CSRF_INVALID` fetches a fresh token and retries the request once, which covers a stale cookie after logging in from another tab.
  - Any `401 UNAUTHENTICATED` calls a global "unauthenticated" handler. `/auth/me` opts out, since a 401 there just means logged out.
  - It parses the error body into a typed `ApiError { status, code, message, details }`. A request that gets no response is `NETWORK_ERROR` (status 0); an error body that isn't the API's (a proxy's 502 page) is `INTERNAL`.
- **Auth state** (`features/auth/AuthProvider.tsx` + `useAuth()`):
  - The current user is the query `['me']` with `staleTime: Infinity`. Its fetcher ensures the CSRF cookie exists, then calls `GET /auth/me`. A 401 resolves to `null` (logged out), not an error.
  - The status is one of `loading | authenticated | anonymous | error`. `error` means the server couldn't be reached, which is different from being logged out, and shows a "Try again" screen.
  - `login` and `register` put the returned user straight into the `['me']` cache, so no extra `/auth/me` call is needed.
  - `logout` calls the endpoint (a failure still logs this browser out), then clears `['me']` **and every other cached query**, so the next user never sees the previous user's data. After a logout the login page has no `from`, so the next login (maybe someone else's) lands on Today.
  - A 401 on any request while authenticated means the session expired: clear the cache, set `['me']` to `null`, and show a "Your session ended. Log in again." toast.
- **Query keys** are defined centrally in `lib/query-keys.ts`, e.g. `['me']`, `['today', date]`, `['habits', filters]`, `['habit', id]`, `['cores']`, `['stats', 'overview', range]`, `['stats', 'habit', id, range]`, `['calendar', from, to]`, `['todos', month]`.
- **Invalidation map** (after a mutation succeeds):

| Mutation | Invalidate |
|---|---|
| log write | `today` (every cached day: streaks and the week's hits run across days), `habit/:id`, `stats`, `calendar` |
| habit create/edit/archive/delete | `habits`, `today`, `cores`, `stats`, `calendar` |
| habit order | `habits`, `today`, `stats`, `calendar` |
| core CRUD/order | `cores`, `today` (a core archive also `calendar`) |
| note write | none: written straight into every cached `calendar` range holding that date (refetched on error) |
| to-do write | the month's `todos` (the cache is updated first) |

### 7.3 Optimistic logging

Logging must feel instant, and stay correct:

1. **Unsaved values are overrides,** kept in a small store keyed by date and habit and applied on top of the server's day with `applyOverrides`. That recomputes the habit's progress (`computeProgress` against the log's `targetSnapshot`, or the day's target for a new log), the day's average and the week's hits (`isHit`). A background refetch can never wipe a pending change, because the override wins until the habit is idle.
2. **Writes for one habit go out in order,** one after another, so a typed value can't overtake an earlier increment. Typing a value drops the habit's unsent taps.
3. **On success, once the habit has nothing else pending,** the server's `{ log, habitProgress, currentStreak }` is merged into `['today', date]`, the override is dropped, and the day is refetched quietly (for the week's hits and the streaks).
4. **On error,** the override is dropped (the saved value shows again) with the toast "Couldn't save that. Check your connection and try again.", or the API's own message where it has one (a day outside the window, an archived habit).
5. **Counter buttons** (`+` / `−`) debounce sends by 400 ms and send the summed `delta` through the increment endpoint, so rapid taps don't flood the API. Unsent taps are flushed with `fetch(…, { keepalive: true })` when the page is hidden or reloaded.

### 7.4 Duration timer

- A Zustand store holds `{ habitId, habitName, date, startedAt } | null`, persisted to `localStorage` so a running timer survives a refresh or a closed tab.
- **Only one timer runs at a time.** Starting another asks to stop the current one first (its time so far is logged).
- **On stop:** `delta = floor((now − startedAt) / 1000)` seconds is sent via the increment endpoint, and the store is cleared. Under a second logs nothing.
- A running timer shows live elapsed time on the habit card and as a small indicator in the sidebar (and the phone header), linking to the day it's logging to.
- **Midnight edge case:** if the timer was started on a previous date, the time is credited to the **start date**, and a toast explains this. If that date has already left the backfill window, a dialog offers "Log to today" (the minutes editable) or "Discard".
- **Sanity limit:** if more than 6 hours have elapsed, the app asks "Still going? Log X h Y min?" with the minutes editable before saving, or "Keep going".

### 7.5 Pages in detail

#### Onboarding (`/onboarding`)

Two steps with a progress indicator. State is held locally and submitted at the end. Step 1 is required; adding habits in step 2 is optional.

1. **Your cores:** preset chips (Health, Career, Mind, Relationships, Finance, Learning) plus "Add your own". At least one is required. Each core can have its color and icon edited.
2. **First habits:** suggested templates per selected core (e.g. Health: "Walk 20 min", "Drink 8 glasses"; Mind: "Meditate 5 min"). Users can also create a habit from scratch with a compact version of the habit form. The UI gently recommends 2–3 habits and soft-warns above 5 ("Starting small makes it stick. You can add more anytime."). The step's button is "Start" ("Skip for now" with no habits), and it submits everything.

**Submit:** `POST /cores/batch`, then the habits, then `POST /me/onboarding/complete`, then navigate to `/today`. If a step fails, the user stays on it and the data already created is reused on retry. Track created ids in state so nothing is duplicated. The draft and those ids are kept in sessionStorage (per user), so a reload mid-way resumes too. An account that already has cores can skip onboarding ("I'm already set up").

#### Today (`/today`)

- **Header:**
  - The date, with ‹ › arrows to navigate back up to 6 days. Past dates show a "Past day" pill and a "Back to today" button.
- **Note bar** under the title: a "Note" label and one line for the shown day's note. It saves on Enter or blur, Escape reverts, and clearing it deletes the note. Placeholder: "Anything about today? It shows next to the date in Logs." ("Anything about today?" on phones).
- **Time-of-day groups** (Morning, Afternoon, Evening, Anytime): empty groups are hidden, and habits are ordered by `sortOrder`.
- **Habit card**, depending on type:
  - **Toggle:** a large circular check button. Tapping toggles it.
  - **Count:** `− value / target unit +`, where tapping the value opens a number input, plus a progress bar.
  - **Duration:** `value / target` in minutes, a ▶ start / ■ stop button, a "+ add time" button (opens a minutes input), and a progress bar.
  - **Always shown:** a core color stripe and the 🔥 streak count.
  - **Kebab menu:** Edit, View stats, Archive.
- **"This week" section** for `TIMES_PER_WEEK` habits, after the groups: each card's line reads e.g. "Health · 2 of 3 this week". Habits whose quota is met collapse into a "Done for the week (N)" row but can still be logged.
- **Side column** (wide screens), beside the habits:
  - the **progress** card: a circular ring showing `dayProgress` and a one-line message based on it (see section 14);
  - the **week card**: "This week" with its dates ("Dec 21 – 27"), every non-archived habit × Mon–Sun as marks ([2.10](#210-marks)), the shown day emphasised. Rows link to the habit pages, and the footer "Open December →" goes to `/logs?month=YYYY-MM`. It's read from `/calendar` for the week, and hidden when there are no habits or it failed to load;
  - the **to-do card**: "To do this month", the month's open items (up to 5) with checkboxes. An item ticked here stays, struck through, until the page is left. Footer "All N items →" to Logs. With none open: "Nothing to do this month." or "All done for this month."
- **Phones:** the progress first, then the note and the habits, then the week and to-do cards.
- **Empty state:** "Nothing scheduled today. Enjoy it, or add a habit." Adding a habit opens the habit dialog.
- **Floating "+ Habit" button:** opens the habit dialog over Today.

#### Logs (`/logs?month=YYYY-MM`)

A month at a glance, from `GET /calendar` for the month and `GET /todos?month=`.

- **Pager:** "‹ December 2026 ›", from the first habit's start month up to next month. Any other or malformed month redirects to this month.
- **Legend** above the grid: Done, Partly, Missed, Still open today, Bonus, and "Blank = not due" ([2.10](#210-marks)). A **"Show archived"** switch shows archived habits, hidden by default.
- **Grid:** one row per day, the 1st on top, with the weekday letter and the day number. A rule under every Sunday closes each week; today's row is highlighted; future days are muted and empty. One column per habit, its name rotated and linking to the habit page, then a **Note** column. On phones the day and note columns stay pinned while the habit columns scroll sideways.
- **Notes** are edited in place in the Note column, on any date (today shows "Add a note…").
- **Editing marks:** inside the backfill window (today and the 6 days before), on or after the habit's start date, and not archived. A yes/no habit flips on tap; a count or duration opens a small popover field (minutes for durations). The mark changes at once and goes back with a toast if the save fails. Older days, future days and archived habits are read-only.
- **Side column:**
  - **"To do in December":** the full list. Tick items, "+ Add item" (the field stays open for the next one), and Rename or Delete from each item's menu. At 50 items the limit message shows.
  - **"Editing"** help: "Tap a mark from the last 7 days to change it. Older days are locked." and "A line under Sunday closes each week. Weekly habits count Monday to Sunday."

#### Cores (`/cores`)

- Core cards, reorderable with dnd-kit. Each card shows:
  - an icon, name and color
  - its habits, as compact rows
  - actions: add habit (opens the habit dialog with this core preselected), edit core, archive
- A "Show archived" toggle at the bottom shows archived cores, each with Unarchive.
- An "Add core" button; with no cores yet, the presets are one-click starts.
- The icon picker offers a curated, searchable set of lucide icons for life areas (`lib/core-icons.ts`), not all of lucide.

#### Habit form (dialog for new, `/habits/:id/edit` for editing)

**New habits** are created in a modal dialog over the current page, opened from Today's "+ Habit" button, a core card's "Add habit" or an empty state. From a core card, that core is preselected. On phones (below the `sm` breakpoint) it's a drawer from the bottom (shadcn's `Drawer`, built on vaul) instead, which can also be swiped down to close. The body scrolls while its title and actions stay visible. Saving closes it with a toast, and the user stays on the page. **Editing** is a page, `/habits/:id/edit`.

Both have the same sections:

1. **Basics:** name, core (select).
2. **Type:** segmented control for Toggle / Count / Duration. It's disabled when editing, with a hint: "To change the type, create a new habit." The schedule type is locked the same way (its interval, days or weekly count stay editable), and the start date can't change.
3. **Target:**
   - Count: number plus unit.
   - Duration: minutes, with hours shown when ≥ 60. Fixed steps and limits are in minutes too; the form converts to seconds.
   - Toggle: hidden.
4. **Repeat:** a segmented control for **Daily | Weekly | Times a week** (`DAILY`, `SPECIFIC_DAYS`, `TIMES_PER_WEEK`). Daily shows an "Every N days" stepper (1–30, 1 by default), Weekly the weekday chips, and Times a week its stepper (1–7).
5. **Time of day:** Morning / Afternoon / Evening / Anytime.
6. **Start date** (optional): today by default, from 6 days back (so recent days can be logged) to a year ahead.

When editing the interval of an existing daily habit, a note says: "The new rhythm starts today. Past days keep the old one."

Validation uses the shared zod schema on the converted payload, so the same errors appear client-side and server-side; the cross-field rules are checked even while a plain field is invalid. An edit sends only the fields that changed.

#### Habit detail (`/habits/:habitId`)

- Header: name, core, current target, schedule, current and longest streak.
- Range selector: 30d / 90d / 365d, kept in the URL (`?range=90d`).
- **Heatmap:** calendar grid with columns per week. Cell intensity shows progress, unscheduled days are hollow, and bonus logs get a dot. Hovering shows the date and value.
- **Totals:** completion rate (hits of due days, or of sessions for a weekly habit), total minutes/units.
- **Log history:** a list of the last 14 days, each with its mark ([2.10](#210-marks)), with inline editing within the backfill window (never before the start date; read-only for an archived habit).
- Each chart has a Chart | Table switch, so its numbers are readable without seeing it.

#### Stats (`/stats`)

- Range tabs: 7d / 30d / 90d / 365d, kept in the URL (`?range=`).
- **KPI row:** overall completion rate (the average of the habits' rates), and best current streak. Unfinished days and weeks don't count until they're done, so the rate doesn't dip every morning.
- **Completion over time:** a line chart of the daily rate.
- **By core:** horizontal bars per core.
- **Streak leaderboard:** your top 5 habits.

#### Settings (`/settings`)

Sections:

- **Profile:** name, username (read-only).
- **Timezone:** select, prefilled from the browser. Shows a warning if the browser timezone differs from the saved one ("Your device is on Asia/Baku but your account uses UTC. Update?"). Today shows the same prompt as a banner; "Not now" is remembered for that device timezone.
- **Password:** change password.
- **Archived:** archived cores and habits, each with an Unarchive action.
- **Theme:** light, dark or system.
- **Danger zone:** log out of all devices (`POST /auth/logout-all`), delete account (requires the password).

### 7.6 Shared UI components

`HabitCard` (with `ToggleControl`, `CounterControl`, `DurationControl`), `Mark` (and the marks legend), `NoteBar`, `WeekCard`, `TodoCard` / `TodoList`, `AddHabitDialog`, `ProgressRing`, `ProgressBar`, `StreakBadge`, `CoreChip`, `CorePicker`, `IconPicker`, `ColorPicker`, `WeekdayPicker`, `DurationInput`, `SortableList`, `ConfirmDialog`, `EmptyState`, `Heatmap`, `PageHeader`, `DateNavigator`.

**Design language.** A light grey page with borderless white cards (`rounded-3xl`, about 18 px with `--radius` at 0.5rem) on it; grey fills (inputs, selects, icon tiles) inside the cards; pill-shaped buttons (`surface` white on the page, `default` black, `secondary` grey inside cards). Section titles sit on the page above their card (`Section`); dashboard cards carry a small muted label instead (`Panel`). Card titles are semibold, in the foreground colour. Lists use the shadcn `Item` rows: an icon in a grey circle (core and habit-type icons are always circles), a title and a muted line, a value or chevron on the right, separators inset past the tile. Everything is monochrome (black progress bars, chart bars and rings); a core's color appears only where it identifies the core: its icon tile, the heatmap and the pickers. Navigation is a top bar (the sections as a pill group, then Settings and the account in one pill), with a floating pill tab bar on phones; detail pages get a "← Back" pill. The selected segment of a segmented control is a solid primary pill everywhere. A solid `--highlight` token marks today's row on Logs. Streak text is orange-700 in light mode, for contrast. Dark mode is the same design on a near-black page (page `oklch(0.145)`, cards `oklch(0.205)`, fills `oklch(0.265)`).

### 7.7 Accessibility and responsiveness

- All controls are reachable by keyboard. Toggle buttons use `aria-pressed`, and counters have labelled buttons ("Increase pages").
- Progress is never conveyed by color alone: there's always a number or icon too.
- Heatmap cells have `aria-label`s, and the chart has a table fallback.
- Marks differ by shape, not colour, and each cell has an accessible name ("Tue, Dec 22: missed").
- Light and dark themes via Tailwind's `dark:` and CSS variables (shadcn default). The theme follows the system and can be overridden in settings.
- Layouts are tested at 360 px, 768 px and 1280 px.

---

## 8. Shared package

`packages/shared` is the single source of truth for types and rules. It is ESM-only (NestJS 12 and Vite both consume ESM), built with `tsdown`, and exposed via `exports` in `package.json`.

```
packages/shared/src/
├── index.ts
├── enums.ts                  # HabitType, ScheduleType, TimeOfDay, ... (string unions + arrays)
├── constants.ts              # LIMITS (timesPerWeek: 7, backfillDays: 6, ...), CORE_PRESETS, COLOR_PALETTE, HABIT_TEMPLATES
├── schemas/                  # zod: auth, user, core, habit, log, note, todo, calendar, query params
├── types/                    # API response types (TodayResponse, StatsOverview, DayNoteDto, TodoDto, CalendarDto, ...)
├── dates/
│   ├── local-date.ts         # LocalDate = "YYYY-MM-DD" branded string; parse/format/add
│   ├── today.ts              # todayIn(tz), nowIn(tz)
│   ├── week.ts               # weekStartOf(date), weekRange, isoWeekday
│   └── month.ts              # LocalMonth = "YYYY-MM"; monthOf, monthStart, addMonths, monthRange, monthDays
├── schedule/
│   ├── is-scheduled.ts       # isScheduledOn(schedule, date)
│   └── history.ts            # targetOn(date, changes), scheduleOn(date, changes)
└── progress/
    ├── progress.ts           # computeProgress(value, target), isHit(log)
    ├── weekly-rate.ts        # weeklyRate(habit, logs, week)
    └── streaks.ts            # currentStreak(...), longestStreak(...)
```

**Rule:** no Prisma, Nest, or React imports in this package. Only `zod` and `luxon`.

---

## 9. Dates, timezones and weeks

Getting this wrong causes the subtlest bugs, so the rules are strict:

1. **Weeks are ISO weeks:** Monday to Sunday. There is no user setting for this in the MVP.
2. **"Today" is always computed from `user.timezone` on the server.** The client sends dates explicitly (`?date=`), and the server validates them against its own computation of today.
3. **Local calendar dates** (`HabitLog.date`, `startDate`, `effectiveFrom`, `DayNote.date`, `TodoItem.month` as the month's first day) are `@db.Date` columns and `"YYYY-MM-DD"` strings in the API. **Instants** (`createdAt`, `archivedAt`) are `timestamptz` and ISO strings.
4. **All date math uses luxon with an explicit zone**, through the shared helpers. A lint rule (`no-restricted-syntax`) forbids `new Date()` and `Date.now()` in `packages/shared/src/{progress,schedule}`. Callers pass `now` in, which also makes the functions testable.
5. **Timezone change:**
   - The new timezone applies from the next request.
   - Existing logs keep their dates.
   - If the change makes "today" jump backward or forward a day, the backfill window absorbs it.
6. **DST:** luxon handles it. Tests cover a week containing a DST switch (e.g. `Europe/Berlin` in late October).

---

## 10. Security

- **Authorization:** every query is scoped by `userId`, and there is an e2e test per resource that tries to access another user's records and expects a 404.
- **Session security:** the `SESSION` cookie is `HttpOnly; Secure; SameSite=Lax`, so there is nothing for an XSS attack to read. Only the token's SHA-256 is stored. Sessions are revocable by deleting the row. See [6.4](#64-authentication).
- **CSRF:** a session-bound, signed `XSRF-TOKEN` is required in the `X-XSRF-TOKEN` header on every unsafe method, including login and logout.
- **CORS:** not enabled. The SPA and the API share one origin (`https://notch.emindabakhov.com`), so no other site can read API responses. Requests another site manages to send are stopped by `SameSite=Lax` and the CSRF check.
- **Headers:** `helmet` defaults, including a strict CSP for the SPA (served by the same NestJS app).
- **Throttling:** login and register only (10 per minute per IP). No global limit; this is a personal tool.
- **Registration:** invite code + `MAX_USERS` cap. Nobody can sign up without the code.
- **Input limits:** string lengths are capped in zod (names 80, descriptions 1,000, day notes 200, to-do titles 120), and a month holds at most 50 to-dos. Arrays are capped (order arrays 200). The JSON body limit is 100 kB.
- **Account deletion:** cascades and is irreversible. It requires the password.
- **Secrets:** come from env only. `.env.example` is committed and `.env` is gitignored.

---

## 11. Testing strategy

| Layer | Tool | What |
|---|---|---|
| Shared domain logic | Vitest | **Highest priority.** Table-driven tests for schedules, schedule and target history (`scheduleOn`, `targetOn`), weekly rate, streaks, DST weeks, and backfill across a target change |
| API services | Vitest | Services with a real test database (Testcontainers) rather than mocked Prisma |
| API e2e | Vitest + Supertest | Auth flow (invite code, max users, same 401 for unknown user and wrong password, session expiry, logout and logout-all, CSRF rejected without or with a stale token), ownership isolation, log write → streak update, habit edits → target changes (same-day folding), notes (any date, trimmed, validated), to-dos (order added, done items keep their place, the 50-a-month limit), calendar (archived habits flagged, future months, the 62-day cap) |
| Web components | Vitest + RTL | `HabitCard` variants, optimistic update rollback, habit form validation and type/schedule switching |
| Web e2e | Playwright | Golden paths (below) against the real API and database |

**Must-have domain test cases** (in the shared package), all with a fixed injected `now`:

1. `SPECIFIC_DAYS` habit logged on an unscheduled day → the log doesn't affect the rate or the streak.
2. Overachievement (value > target) counts as one hit, not more.
3. `DAILY` habit every 10 days, a week with no due day → no rate. Days between due days don't break the streak.
4. An interval, weekdays or quota edit → days before it keep the old schedule (`scheduleOn`), so past rates and streaks don't change. A new interval counts from the day it takes effect.
5. Backfilling across a target change → `targetSnapshot` is the target effective on that date (`targetOn`).
6. `TIMES_PER_WEEK` streak → the current week counts only once its quota is met, and an unfinished week doesn't break it.

**Playwright golden paths:**

1. Register → onboarding (2 cores, 3 habits) → lands on Today.
2. Log a toggle, a count via the `+` button, and a duration via start/stop; reload; the values persist and the day progress is correct.
3. Backfill yesterday; the streak updates.
4. Today: write the day's note, see the week card, and tick a to-do.
5. Logs, the month: page through it, write a note, keep a to-do and change yesterday.

Today and Logs also pass axe's WCAG A and AA checks, in light and dark.

Seed script (`pnpm --filter @notch/api seed [--timezone=…] [--username=…]`): creates a demo user with 8 weeks of realistic logs, four day notes (one in the future) and five to-dos for the current month, two of them done. It's used for local development.

**Playwright setup** (`apps/web/playwright.config.ts`, `pnpm test:e2e`): the built API serves the built web app on port 3100, one origin under the production CSP, as in production. Each run drops and recreates a `notch_e2e` database (on the compose Postgres locally, a service container in CI) and applies the migrations. Each spec registers its own users (through the UI, or `registerViaApi` in `e2e/support/users.ts`), so specs don't depend on each other or on order. The e2e API raises `MAX_USERS` and `AUTH_THROTTLE_LIMIT`.

---

## 12. DevOps and environments

### 12.1 Local development

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
docker compose up -d --wait       # postgres:16 on localhost:5434
pnpm --filter @notch/api exec prisma migrate dev
pnpm --filter @notch/api build && pnpm --filter @notch/api seed   # demo / demo-password
pnpm dev                          # turbo runs api (3000) and web (5173) in parallel
```

The Vite dev server proxies `/api` to `http://localhost:3000`, so the session and CSRF cookies work on the same origin in development, exactly as in production.

### 12.2 Environment variables

**API (`apps/api/.env`):**

```
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5434/notch
SHADOW_DATABASE_URL=postgresql://postgres:postgres@localhost:5434/notch_shadow   # drift check only
LOG_LEVEL=info
SESSION_TTL_DAYS=30
COOKIE_SECURE=false              # defaults to true; false only for local plain HTTP
CSRF_SECRET=change-me            # 32+ characters, e.g. `openssl rand -base64 48`
INVITE_CODE=change-me            # 8+ characters
MAX_USERS=1                      # raise to invite someone
AUTH_THROTTLE_LIMIT=10           # login and register attempts per minute per IP; raised only for Playwright
TRUST_PROXY=false                # number of proxies in front of the app; 1 behind the host's reverse proxy
WEB_DIST_DIR=                    # path to the built SPA; set by the Docker image (/app/static)
```

**Web:** none. The app calls `/api/v1` on its own origin (the Vite proxy in development).

### 12.3 CI (GitHub Actions)

On every push to `main` and every PR (`.github/workflows/ci.yml`):

1. pnpm install (`--frozen-lockfile`), with cache.
2. `prettier --check .`
3. `turbo run lint typecheck test build`. The e2e tests start their own Postgres with Testcontainers.
4. Check that `prisma migrate diff` has no drift (against a Postgres service used as the shadow database).
5. Build the production image (job `image`, after the checks pass). On pushes to `main` it's pushed to `ghcr.io/emin1731/notch` as `latest` and `sha-<commit>`; on PRs it's only built.
6. Playwright (job `e2e`, in parallel with the checks): builds the API and the web app and runs the golden paths against a Postgres service. The `image` job waits for it too.

### 12.4 Deployment

- **Domain:** `https://notch.emindabakhov.com`, on the existing hosting.
- **One app, one origin:** a single Docker image (multi-stage build, `node:26-slim`) contains the API and the built SPA. NestJS serves the SPA from `WEB_DIST_DIR` (falling back to `index.html` for client routes, with hashed `/assets` cached for a year) and the API under `/api/v1`. Until the web app exists, the image serves a placeholder page. There's no separate web host and no CORS.
- **TLS:** terminated by the host's reverse proxy, which forwards `X-Forwarded-Proto` and `X-Forwarded-For`. Set `TRUST_PROXY=1` (one proxy hop) so Express sees HTTPS (required for the `Secure` cookies) and the real client IP (required for throttling). The cookies are never sent over plain HTTP.
- **Release:** CI publishes the image to GHCR; the server runs `docker compose pull && docker compose up -d` with [`deploy/compose.yml`](../deploy/compose.yml). The container runs `prisma migrate deploy` on start. `GET /api/v1/health` checks the DB connection and is the container's health check. The full runbook is [deploy.md](deploy.md).
- **First user:** after the first deploy, run `user:create` (or register with the invite code).
- **Database:** PostgreSQL 16 in the same Compose stack (named volume). A `backup` service writes a daily `pg_dump` to `deploy/backups/`, keeps 14 days, and `scripts/verify-backup.sh` checks that a dump restores.
- **Monitoring:** pino logs in the host's log viewer and the health endpoint. No error-tracking service.

---

## 13. Delivery phases

Each phase ends in a working, demo-able state. Shared-package logic for a phase is written **before** the API and UI that use it.

> The backend was built first, in the sprints described in [backend-sprints.md](backend-sprints.md). The web app follows in the sprints of [web-sprints.md](web-sprints.md). Together they replace the phases below, which are kept for reference.

### Phase 0: Foundation

- [ ] Monorepo: pnpm workspaces, Turborepo, `packages/config` (tsconfig, eslint, prettier)
- [ ] `packages/shared` skeleton (ESM, tsdown); imported successfully by both apps
- [ ] NestJS app: config module with zod env validation, Prisma module, pino, helmet, cookie-parser, global prefix, exception filter, health endpoint, Swagger, serve-static for the SPA in production
- [ ] Vite app: Tailwind, shadcn/ui init, router, TanStack Query provider, layout shell (sidebar + bottom nav), theme, `/api` dev proxy
- [ ] docker-compose (Postgres); first migration
- [ ] CI pipeline; Husky + lint-staged

**Done when:** `pnpm dev` runs both apps, the web app shows the shell, `/health` returns ok, and CI is green.

### Phase 1: Authentication and users

- [ ] Prisma: `User` (username), `Session`
- [ ] Auth module: CSRF endpoint, invite-only register with `MAX_USERS`, login, `/auth/me`, logout, logout-all
- [ ] `SessionGuard` and `CsrfGuard` (global), `@Public()`, `@CurrentUser()`, throttling on login/register, `trust proxy`
- [ ] Users module: update profile and timezone, change password (drops other sessions), delete account
- [ ] CLI scripts: `user:create`, `user:set-password`
- [ ] Web: login and register pages (timezone detection); api-client with CSRF header and 401 handler; `AuthProvider` / `useAuth` with the four statuses; `RequireAuth` with return-to
- [ ] Tests: auth e2e (invite code, max users, credential errors, CSRF, expiry, logout-all)

**Done when:** a user can register with the invite code, stay logged in across reloads and restarts, log out (also from all devices), and have their password reset from the CLI.

### Phase 2: Cores

- [ ] Prisma: `Core`
- [ ] Shared: schemas, presets, palette
- [ ] API: cores CRUD, order, archive cascade, delete guard
- [ ] Web: Cores page (sortable), core create/edit dialog with icon and color pickers
- [ ] Tests: ownership e2e; archive cascade; delete guard

**Done when:** a user can set up, reorder, edit and archive their cores.

### Phase 3: Habits

- [ ] Prisma: `Habit`, `TargetChange`
- [ ] Shared: habit schemas with cross-field refinements, `isScheduledOn`, `scheduleOn`
- [ ] API: habits CRUD, order, archive; target and schedule edits write a TargetChange
- [ ] Web: habit form (a dialog for new habits, a page for editing) with all sections; habits shown on core cards
- [ ] Tests: schema refinements, schedule helpers, change recording (same-day folding)

**Done when:** a user can create every combination of type × schedule and see habits in the structure.

### Phase 4: Logging and the Today screen

- [ ] Prisma: `HabitLog`
- [ ] Shared: `computeProgress`, `isHit`, `weeklyRate`, `currentStreak`, `longestStreak`, `targetOn(date)`
- [ ] API: logs upsert/increment/delete with backfill validation, target snapshot from the effective target, longest-streak recompute; `/today` aggregated endpoint (three queries)
- [ ] Web: Today page with date navigator, groups by time of day, `HabitCard` for each type, optimistic updates with rollback, debounced counters, persisted duration timer with edge cases, weekly-quota section, day progress ring, empty states
- [ ] Tests: streak rules for all schedules, backfill limits, optimistic rollback, timer midnight and long-run prompts

**Done when:** the user can log every habit type for today and the past 6 days, and see progress and streaks update instantly and correctly.

### Phase 5: Stats

- [ ] Shared: range helpers, heatmap builder
- [ ] API: `/stats/overview` and `/stats/habits/:id`
- [ ] Web: Stats page (KPIs, completion line, by-core bars, streak leaderboard); habit detail page (heatmap, totals, editable recent log list)
- [ ] Tests: stats calculations against seeded fixtures; chart table fallbacks

**Done when:** a user with 8 weeks of seeded data sees accurate, readable stats at every range.

### Phase 6: Onboarding, settings and copy

- [ ] Shared: habit templates per core preset
- [ ] Web: 2-step onboarding with resumable submission; `RequireOnboarded`; settings page (profile, timezone mismatch prompt, password, archived items, log out everywhere, delete account)
- [ ] Copy pass across every screen using the guide in section 14; centralize strings in `features/*/copy.ts` (ready for i18n later)
- [ ] Empty, loading (skeletons) and error states for every page

**Done when:** a brand-new user goes from sign-up to a populated Today screen in under two minutes, and every state has intentional copy.

### Phase 7: Hardening and launch

- [ ] Playwright golden paths green in CI
- [ ] Accessibility audit (axe) and keyboard pass; responsive checks at 360 / 768 / 1280
- [ ] Dockerfile (API + built SPA), production env, deploy to `notch.emindabakhov.com` behind the host's TLS proxy
- [ ] Database backups verified with a restore test
- [ ] First user created; invite code set

**Done when:** the app runs at `https://notch.emindabakhov.com`, survives a redeploy without logging you out, and backups restore.

---

## 14. Tone and copy guide

**Voice: firm but friendly.** Like a good coach: direct, honest about results, never shaming, and brief. Use second person and plain words. No profanity, no guilt-tripping, no exclamation-mark spam (one per screen at most, reserved for real wins).

| Moment | Example copy |
|---|---|
| Day progress 0% | "Fresh day. Start with the easiest one." |
| Day progress 1–49% | "Momentum's started. Keep it going." |
| Day progress 50–99% | "More than halfway. Finish strong." |
| Day progress 100% | "Everything done. That's how it's built." |
| Streak broken (habit detail) | "Streak reset. Your longest is still 21 days. Go beat it." |
| Interval edit note | "The new rhythm starts today. Past days keep the old one." |
| Too many habits (onboarding) | "Starting small makes it stick. You can add more anytime." |
| Error saving | "Couldn't save that. Check your connection and try again." |
| Note bar (Today) | "Anything about today? It shows next to the date in Logs." ("Anything about today?" on phones) |
| Note cell (Logs, empty) | "Add a note…" |
| To-do card, empty | "Nothing to do this month." |
| To-do card, all ticked | "All done for this month." |
| To-do limit | "At most 50 items a month" |
| Logs editing help | "Tap a mark from the last 7 days to change it. Older days are locked." |
| Logs week help | "A line under Sunday closes each week. Weekly habits count Monday to Sunday." |

---

## 15. Out of scope and future work

Listed so the architecture leaves room for them without building them now:

| Feature | Notes for later |
|---|---|
| AI daily prioritization | Will read `/today` data; add a `priority` field to the Today response |
| AI accountability chat and conversational logging | New `ai` module that calls the existing logs service. Logging stays in one code path |
| Automatic audits / AI daily summaries | Generated from the same stats queries |
| Essentialism (pruning ignored habits) | Can reuse weekly rates: suggest archiving habits under 20% for 4+ weeks |
| Reminders and notifications | Web push first; would add a `Reminder` table keyed on `timeOfDay`. This is also when a scheduled job (and, with several instances, a Postgres advisory lock) becomes worth adding |
| Email and self-service password reset | Add an `email` column and a reset-token table; until then, `user:set-password` covers it |
| Error tracking and performance budgets | Sentry, Lighthouse and latency targets if the app ever has users beyond a few |
| Adaptive difficulty (automatic target changes) | Removed; may return later. `TargetChange` already records every target edit |
| Pause / vacation mode | Add `pausedFrom`/`pausedTo` on Habit; paused days and weeks don't count in rates and don't break streaks |
| Phone installation (PWA) | A web app manifest and icons so the app opens full-screen from the home screen; offline logging would need a sync queue |
| Mobile apps | API is already client-agnostic; the shared package can be reused in React Native |
| Configurable week start (Sunday) | `weekStartOf` already centralizes this |
| Social / accountability partners, payments, i18n | Not planned for MVP |
