# Redesign 2: Today and Logs

The plan for the redesign in the two mockups (`Today.pdf`, `Logs – month view.pdf`, December 2026). It follows the shape of [web-sprints.md](web-sprints.md): phases you can ship one by one, each with its tasks, tests and a "done when". Behaviour that changes is written back into the [plan](habit-tracker-implementation-plan.md) in the last phase.

**Ground rules** (same as the web sprints)

- Business rules live in `@notch/shared` or the API, never in components.
- Every new screen part has loading, empty and error states, and works by keyboard, at 360/768/1280 px, in light and dark.
- All phases are built on one branch, `redesign-2`, merged into `main` once the redesign is finished. Each phase ends with its tests green (`pnpm typecheck && pnpm lint && pnpm test`, plus `pnpm test:e2e` where Playwright changes).
- Items marked **Decide** have a recommended default. Confirm or change them before the phase starts.

---

## 1. What the mockups change

### Today

| Part | Today's app | Mockup | Work |
|---|---|---|---|
| Top bar: wordmark, section pill, ⚙ + avatar pill | Same (`AppShell`, `AccountPill`) | Same | Token tweaks only |
| Title and `‹ Sun 27 Dec ›` pill | `DateNavigator` | Same | None |
| **Note bar** ("Anything about today? It shows next to the date in Logs.") | — | One line under the title | **New** (backend + UI) |
| Groups (Morning, Evening, This week) and habit cards | `HabitCard`: toggle circle, core icon tile, flame streak, ⋯ menu, counter, timer, progress bar | Same | Small: weekly habits say "Health · 2 of 3 this week" in words instead of `WeekDots` |
| Progress card (ring, "Today's progress", message) | Side column | Same | None |
| **"This week" card**: every habit × Mon–Sun, marks, "Open December →" | — | Side column | **New** (backend + UI) |
| **"To do this month"**: open items with checkboxes, "All 5 items →" | — | Side column | **New** (backend + UI) |
| Floating "+ Habit" button | Bottom right | Not shown | **Decide** (below) |

### Logs

| Part | Today's app | Mockup | Work |
|---|---|---|---|
| Range control (7/30/90 days, 1 year), newest day first | `LogsPage` + `DayGrid` on `GET /stats/overview` | `‹ December 2026 ›` month pager; days 1→31 top to bottom, future days blank | **Rebuild** |
| Marks | Filled/pie/hollow circles, dots | ✕ done, ╱ partly, • missed, dashed ○ still open today, ⊗ bonus, blank = not due | **New mark set** (shared with Today's week card) |
| Habit names | Horizontal, two lines | Rotated column headers | Restyle |
| Weeks | — | A rule under every Sunday | New |
| **Note column** | — | Each day's note; today's row says "Add a note…" | **New** (uses the notes from Today) |
| Today's row | Bold "Today" | Highlighted row | Restyle |
| **Editing in the grid** | Only on the habit page | "Tap a mark from the last 7 days to change it. Older days are locked." | **New** interaction |
| **"To do in December"**: all items, done ones struck through, "+ Add item" | — | Side column | **New** (same to-dos as Today) |
| "Editing" help card | — | Side column | New (copy fix below) |
| "Show archived" switch | Bottom of the page | Not shown | Keep (**Decide**) |

**Copy fix:** the mockup's help card ends "…the same week your targets are reviewed on". Targets aren't reviewed any more (Levels were removed), so it becomes: "A line under Sunday closes each week. Weekly habits count Monday to Sunday."

### Not in the mockups

Cores, Stats, the habit page, the habit form, Settings, auth and onboarding keep their layout. They pick up the new tokens in R6.

---

## 2. Decisions

**Decided by the mockups**

- The design is shown in dark; light and system themes stay (`ThemeMenu`). R0 tunes the dark tokens to the mockup and keeps light in step.
- Marks mean the same everywhere (Logs, Today's week card) and come from one function.
- Notes are per day, not per habit. To-dos are per calendar month.

**Decide** (defaults in bold)

1. **Notes on which days?** **Any date**, past or future: the mockup has "New Year's Eve" on the 31st. Notes don't touch stats, so the 7-day backfill window doesn't apply. One line of text, **at most 200 characters**.
2. **To-dos that aren't done at the month's end:** **they stay in their month** (no carry-over). A "move to next month" action can come later.
3. **Which months can Logs show?** **From the user's first habit start, up to next month** (so next month's to-dos and notes can be planned). Earlier months show "Nothing logged yet."
4. **Archived habits on Logs:** **hidden unless "Show archived" is on** (as now). With it on, an archived habit only shows in months where it had days.
5. **The "+ Habit" button on Today:** **keep it, restyled**, because the mockup has no other way to add a habit from Today. (Alternatively drop it and rely on Cores plus the empty state.)
6. **Phones:**
   - Today shows **the progress card first, then the habits, then the week card and the to-dos**.
   - Logs keeps **the day and note columns pinned** while the habit columns scroll sideways. The note is cut to one line, and tapping it opens an editor.
7. **To-do order:** **in the order added**, done items stay in place struck through (as in the mockup). Drag to reorder: later.

---

## 3. Phases

| Phase | Theme | Size | Depends on |
|---|---|---|---|
| [R0](#r0-design-foundation) | Tokens, the mark set, shared week/month helpers | S | — |
| [R1](#r1-day-notes-backend) | Day notes: model, API, tests | S | — |
| [R2](#r2-monthly-to-dos-backend) | Monthly to-dos: model, API, tests | S | — |
| [R3](#r3-calendar-endpoint-backend) | `GET /calendar`: habits × days + notes for a date range | M | R1 |
| [R4](#r4-today) | Today: note bar, week card, to-do card, weekly text | M | R0–R3 |
| [R5](#r5-logs-month-view) | Logs: month view, note column, editing in the grid, to-dos | L | R0–R3 |
| [R6](#r6-restyle-polish-docs) | Restyle the other pages, accessibility, golden paths, docs | M | R4, R5 |

R1–R3 are independent of the UI and can go in one backend PR. R5 carries most of the risk: a dense grid that has to stay editable, accessible and usable on a phone.

---

## R0: Design foundation

**Goal:** the visual language both screens share, with no behaviour change.

- [x] **Tokens** in `apps/web/src/styles.css`:
  - Match the mockup's dark palette: a near-black page (≈ `oklch(0.12 0 0)`), cards one step up (≈ `oklch(0.19 0 0)`), hairline borders.
  - Muted text for secondary lines and legend labels.
  - Highlighted row (today in Logs): a slightly lighter fill than the card.
  - Keep the light theme's structure in step.
  - Check contrast (AA) for muted text and marks in both themes.
- [x] **Mark model** in a new `apps/web/src/features/calendar/mark-model.ts`. `markOf(day | undefined, { weekly, today })` returns `'done' | 'partly' | 'missed' | 'open' | 'bonus' | 'blank'`, checked in this order:
  1. No day data (before the habit started, after it was archived, a future date): `blank`.
  2. Not due and something was logged: `bonus`.
  3. Not due: `blank`.
  4. Target hit: `done`.
  5. Something logged below the target: `partly`.
  6. A weekly habit (`TIMES_PER_WEEK`) with nothing logged: `blank`. No single day is due, so it's never "missed", matching Gym in the mockup.
  7. Today with nothing logged: `open`.
  8. Otherwise: `missed`.
  - Reuse `dayStatus()` from `features/stats/heatmap-model.ts` for the spoken label of each mark.
- [x] **`<Mark>` component**: inline SVG for ✕, ╱, •, dashed ○ and ⊗, in `currentColor`, about 16 px, with `role="img"` and the label. Add a `<MarkLegend>` with the mockup's six entries.
- [x] **Date helpers** (shared, pure): `monthOf(date) → 'YYYY-MM'`, `monthRange('YYYY-MM') → { from, to }`, `addMonths`, `weekRange` (it exists), and a month-name formatter ("December 2026").
- [x] Unit tests: every branch of `markOf` (one table test per schedule type), and the month helpers around year ends and leap years.

**Done when:** the `<Mark>` set and legend render in a test, and the tokens are reviewed in both themes.

**Done, 2026-12-30:**
- The dark palette is the page `oklch(0.145 0 0)`, cards `oklch(0.205 0 0)` and fills `oklch(0.265 0 0)`.
- `--radius` went from `0.875rem` to `0.5rem`, so cards are about 18 px round, as in the mockup. That changes every page in both themes.
- The month helpers are `LocalMonth`, `localMonthSchema`, `monthOf`, `monthStart`, `addMonths`, `monthRange` and `monthDays` in `packages/shared/src/dates/month.ts`, plus `monthText` in `apps/web/src/lib/stats-format.ts`.
- The marks live in `apps/web/src/features/calendar/` (`mark-model.ts`, `Mark.tsx`).

---

## R1: Day notes (backend)

**Goal:** one line of text per user per day, readable over a range.

- [x] **Prisma model and migration:** `DayNote { id, userId, date @db.Date, text, createdAt, updatedAt }`, with `@@unique([userId, date])` and `user` → `onDelete: Cascade`. Add `User.notes`.
- [x] **Shared:**
  - `schemas/note.ts`: `noteTextSchema` (trimmed, ≤ 200 characters) and `putNoteSchema { text }`.
  - `types/note.ts`: `DayNoteDto { date, text }`.
- [x] **API** (`apps/api/src/notes/`):
  - `PUT /notes/:date` with `{ text }` upserts the note and returns it. An empty text deletes it and returns 204.
  - The date is validated as a `LocalDate` (any day, Decide 1).
  - The read side is served by `GET /calendar` (R3), so there's no list endpoint.
- [x] **Tests:**
  - e2e: upsert, edit, clear, trimming, length limit, a bad date, and that two users' notes on the same date stay separate.
  - `ownership.e2e-spec.ts`: its "covers every route that takes an id" check flags `/notes/:date`. Add a short allowlist for path params that aren't record ids, with a comment.
  - Account deletion removes notes.

**Done when:** notes can be written and cleared over HTTP, and are covered by tests.

## R2: Monthly to-dos (backend)

**Goal:** a short checklist per calendar month.

- [x] **Prisma model and migration:** `TodoItem { id, userId, month @db.Date (first of the month), title, doneAt?, sortOrder, createdAt, updatedAt }`, with `@@index([userId, month])` and `onDelete: Cascade`.
- [x] **Shared:**
  - `schemas/todo.ts`: `monthSchema` (`YYYY-MM`), `createTodoSchema { month, title }` (title 1–120 characters), `updateTodoSchema { title?, done? }`.
  - `types/todo.ts`: `TodoDto { id, month, title, done, createdAt }`.
- [x] **API** (`apps/api/src/todos/`):
  - `GET /todos?month=YYYY-MM` lists in `sortOrder` (Decide 7).
  - `POST /todos` adds at the end.
  - `PATCH /todos/:id` renames, or sets done/undone (`doneAt`).
  - `DELETE /todos/:id`.
  - Add `TODO_NOT_FOUND` to `ERROR_CODES` and `todoNotFound()`.
  - A limit of 50 items per month (`LIMITS.todosPerMonth`).
- [x] **Tests:** e2e for each route and the limit. Add `PATCH` and `DELETE /todos/:id` to `ownership.e2e-spec.ts` (404 `TODO_NOT_FOUND` for another user). Account deletion removes to-dos.

**Done when:** a month's list can be built and ticked off over HTTP.

## R3: Calendar endpoint (backend)

**Goal:** one read for "every habit, day by day, with notes" over a week or a month. Today's week card and the Logs month view both use it.

- [x] **Shared:**
  - `schemas/calendar.ts`: `calendarQuerySchema { from, to }`, with `from ≤ to` and a span of at most 62 days.
  - `types/calendar.ts`: `CalendarDto { from, to, habits: CalendarHabit[], notes: DayNoteDto[] }`. `CalendarHabit` is today's `OverviewHabitDays` plus `archived: boolean` and `startDate`.
- [x] **API** (`apps/api/src/calendar/`):
  - `GET /calendar?from&to` returns every habit whose window overlaps the range, archived ones included and flagged (the client filters them, Decide 4), in habit order.
  - Its `days` come from `buildHeatmap` over `habitWindow` clipped to `min(to, today)`, so future dates have no data, plus the notes in the range.
  - Move the code that builds the overview's `habits` here.
- [x] **Stats clean-up:** drop `habits` from `StatsOverviewDto` and `stats.service.ts`, since Logs was its only user. Move the "day by day: each habit with the same days as its own heatmap" check from `stats.e2e-spec.ts` into a new `calendar.e2e-spec.ts`.
- [x] **Demo seed:** add a few notes (past and future) and five December-style to-dos, two of them done, so the demo looks like the mockups.
- [x] **Tests** (on the demo seed):
  - A week and a month.
  - Future days absent, and a range across a month boundary.
  - An archived habit flagged, and a habit starting mid-month starting there.
  - Notes included, and the span limit.
  - Ownership: Bob's calendar never includes Alice's habits or notes.

**Done when:** `GET /calendar` serves both screens, and the stats overview no longer carries per-day habit data.

**Done, 2026-12-30 (R1–R3):**
- **Notes:** clearing a note is its own route, `DELETE /notes/:date` (204, idempotent). `PUT` requires text, and `ownership.e2e-spec.ts` has a `NOT_IDS` allowlist for both note routes.
- **Stats overview:** `habits` stays on `GET /stats/overview` for now, because Logs still reads it with ranges up to 365 days, longer than the calendar allows. **R5 removes it** once Logs reads `GET /calendar`, and moves the stats e2e "day by day" check then.
- **Calendar range:** a range wholly in the future still lists the habits active in it, with no days, so a future month on Logs keeps its columns.
- **Also fixed:** `?to=soon` on `GET /habits/:id/logs` (and the new `/calendar`) returned a 500, because the range check did date maths on an invalid date. It's a 400 now, with tests.
- **Refactor:** the `:date` path validator moved to `common/pipes/date-param.ts` and is shared by logs and notes.
- **Migration:** `20261230120000_notes_and_todos`. The demo seed adds four notes and five to-dos (two done).

---

## R4: Today

**Goal:** the Today mockup, end to end.

- [x] **Calendar plumbing** (`features/calendar/api.ts`, `hooks.ts`): `useCalendar(from, to)` with a `queryKeys.calendar(from, to)` key under a `calendar` family. Add the family to `invalidate.logWrite`, `habitChange`, `habitOrder`, `coreChange` and `coreArchive`.
- [x] **Note bar** (`features/today/NoteBar.tsx`):
  - A borderless one-line input labelled "Note", with the mockup's placeholder.
  - Reads the selected date's note from the week's calendar query.
  - Saves on blur or Enter (`PUT /notes/:date`) with an optimistic cache update, and Escape reverts.
  - A quiet "Saved" or error toast on failure. 200-character limit with a counter near the end.
- [x] **Week card** (`features/today/WeekCard.tsx`):
  - Header: "This week" and "21 – 27 Dec".
  - Columns M T W T F S S, with the selected day's letter emphasised.
  - Rows: every non-archived habit with days that week, as `<Mark>`s.
  - Footer: "Open December →", linking to `/logs?month=2026-12` (the month of the selected date).
  - A skeleton while loading. The card hides if the calendar fails (the habits still work).
  - Rows link to each habit's page. Read-only (editing happens on Today's cards and in Logs).
- [x] **To-do card** (`features/todos/TodoCard.tsx` plus `api.ts` and `hooks.ts`):
  - "To do this month": the month's open items (up to 5), with checkboxes that tick optimistically.
  - Footer: "All N items →", linking to `/logs?month=…`.
  - Empty state: "Nothing to do this month." with an "Add" link to Logs.
- [x] **Side column:** progress card, then week card, then to-do card on wide screens; Decide 6 on phones. Keep the `TimezoneBanner` and the backfill note.
- [x] **Habit card:** for weekly habits, swap `WeekDots` for "Health · 2 of 3 this week". Check spacing, icon tiles and the progress bar against the mockup.
- [x] "+ Habit" button: per Decide 5.
- [x] **Tests** (component, MSW): calendar, notes and todos mocks next to `test/today-api.ts`.
  - The note saves, clears and reverts on Escape.
  - The week card shows the right mark per state.
  - Ticking a to-do updates the card and the Logs list cache.
  - Logging a habit refreshes the week card.

**Done when:** Today matches the mockup in both themes and at the three widths, and its tests pass.

**Done, 2026-12-30:**
- **Layout:** one grid. Phones read progress, then the note and habits, then the week card and to-dos. Wide screens put progress, week and to-dos in a side column, with no more sticky column.
- **"+ Habit" button:** kept as it was (Decide 5).
- **Habit cards:** the core icon is round, and weekly habits read "Health · 2 of 3 this week" (`WeekDots` is gone). Group titles use the new `Section size="md"`.
- **Week card:** `features/today/WeekCard.tsx`, fed by one `useCalendar` call in `TodayPage`, which also gives the note bar its note. Its region is named "This week, day by day", so it doesn't clash with the "This week" group. The date range never shows years.
- **Note bar:** `features/today/NoteBar.tsx`, through `useSaveNote` in `features/calendar/hooks.ts`. The save shows at once in every cached range, and a failure refetches and shows a toast. Phones get the short placeholder.
- **To-dos:** `features/todos/TodoCard.tsx` (with its `api.ts` and `hooks.ts`). Items ticked here stay, struck through, until the page is left.
- **Tests:**
  - `test/planning-api.ts` has mocks for the calendar, notes and to-dos, and `signedIn()` answers `/calendar` and `/todos` with empty results by default.
  - New `WeekCard.test.tsx` and `TodayCards.test.tsx`, and the calendar invalidations are pinned in `query-keys.test.ts`.

## R5: Logs month view

**Goal:** the Logs mockup: a month on one screen, editable for the last 7 days.

- [x] **Routing and the pager:**
  - `/logs?month=YYYY-MM`, defaulting to the current month. A bad or out-of-bounds month (Decide 3) redirects to the current one.
  - `‹ December 2026 ›` reuses `DateNavigator`'s look. Next is disabled after next month, and previous before the first habit's month.
  - Remove the range control and `useStatsOverview` from Logs.
- [x] **Month grid** (rewrite `features/logs/DayGrid.tsx` as `MonthGrid.tsx`):
  - One row per day, 1 to the end of the month. The day column shows the weekday letter and the number.
  - A border under every Sunday. Today's row is highlighted, and future rows are dimmed and empty.
  - Habit columns use rotated header names that link to the habit page, with the full name in a `title`/tooltip.
  - The table semantics stay (caption, `scope`, row headers), and the header row and day column are sticky.
- [x] **Note column** (`NoteCell.tsx`):
  - Shows the note, cut to one line. Today's empty note shows "Add a note…".
  - Click or Enter edits it in place with the same input and rules as Today's note bar. Any date per Decide 1. Optimistic, and it shares the calendar cache.
- [x] **Editing a mark** (`MarkCell.tsx`):
  - A cell is a button only inside `[earliestDate(today), today]`, on or after the habit's start, and when the habit isn't archived. Other cells are plain marks, and a tooltip says "Older days are locked".
  - **Toggle habits:** a click flips done/not done.
  - **Count and duration habits:** a small popover with the value in the habit's terms (minutes for durations), saved on Enter. Extract `LogInput` from `HabitPage.tsx` into a shared component and reuse it.
  - Writes go through the existing `PUT`/`DELETE /habits/:id/logs/:date`, then invalidate per `invalidate.logWrite`. A failure toasts and the mark goes back.
  - Logging on a day that isn't due is allowed (it becomes a bonus), as the API already allows.
- [x] **Side column:**
  - "To do in {Month}" (`TodoList.tsx`): every item, done ones struck through, inline "+ Add item", and rename and delete from each item's menu.
  - The "Editing" help card with the fixed copy.
  - The legend sits above the grid (`<MarkLegend>`).
- [x] **"Show archived" switch:** keep it (Decide 4), using `CalendarHabit.archived`.
- [x] **Phones:** Decide 6. Check that the pinned columns, the sideways scroll and the popover all work on a 360 px screen with touch.
- [x] **Tests:**
  - Component: month boundaries (28/30/31 days, a month starting on Sunday), Sunday rules, today's row, future rows empty, the pager bounds and URL.
  - Editing: a toggle flips, a count goes through the popover, a locked day isn't a button, an archived habit is read-only, a failed save reverts.
  - Note edit, to-do add/tick/rename/delete, and the archived switch.
  - Update `LogsPage.test.tsx`; the current newest-first tests go.

**Done when:** Logs matches the mockup, every editable mark and note can be changed by keyboard and touch, and its tests pass.

**Done, 2026-12-30:**
- **Backend clean-up from R3:** `habits` is gone from `GET /stats/overview` and `StatsOverviewDto` (and so is `OverviewHabitDays`), along with the stats e2e "day by day" test. The calendar e2e covers that check now.
- **Files:**
  - `features/logs/`: `LogsPage.tsx` (month routing, pager, side column), `MonthGrid.tsx`, `NoteCell.tsx`, `MarkCell.tsx`, `logs-model.ts` (`monthBounds`, `monthParam`, `isEditableDay`). The old `DayGrid.tsx` is gone.
  - `features/todos/TodoList.tsx`: tick, add (Enter keeps the field open for the next item), rename and delete from each item's menu. The monthly-limit message comes through the new `issueMessage` helper in `lib/forms.ts`.
- **Shared with Today:**
  - `LogInput` moved from the habit page to `components/LogInput.tsx`, now with `autoFocus`.
  - `useNoteDraft` (`features/calendar/use-note-draft.ts`) backs both the note bar and the note cells.
  - `useSetDay` (`features/calendar/hooks.ts`) moves the mark at once. A failure toasts, and the refetch puts it back.
- **New colour token:** `--highlight` (`bg-highlight`) for today's row. It's solid, so the pinned day and note columns cover what scrolls under them on phones.
- **Header:** none is pinned while the page scrolls. The table scrolls sideways inside its card, which rules out a pinned header, and the mockup shows the whole month anyway.
- **Fixed while testing:** `?month=soon` crashed the page while the habits were still loading. A bad month now goes straight back to this one.

---

## R6: Restyle, polish, docs

- [x] Apply the tokens and card style to Cores, Stats, the habit page (its heatmap can use the same marks for the "Last 14 days" list), the habit form, Settings, auth and onboarding. Layouts stay.
- [x] Accessibility pass with `@axe-core/playwright` on Today and Logs, including the grid's keyboard order, focus rings on marks, and labels on the rotated headers.
- [x] Playwright:
  - New `e2e/logs.spec.ts`: open the month, page back and forth, write today's note, add and tick a to-do, change yesterday's mark, and check the change on Today.
  - Extend `e2e/today.spec.ts`: note bar, week card, to-do card.
- [x] Performance: one calendar request per month and per week view, with no request per cell. Check that a 31 × 15 grid stays smooth when a mark is edited (memoise the rows).
- [x] **Docs:**
  - [Plan](habit-tracker-implementation-plan.md):
    - 1.1 scope (notes, to-dos, the month view);
    - new rules for notes and to-dos in 2.x;
    - the `DayNote` and `TodoItem` models in 5.1;
    - the notes, to-dos and calendar routes in 6.3, and `habits` removed from the stats overview;
    - Today and Logs in 7.5;
    - copy in 14.
  - [Backend architecture](backend-architecture.md): the new modules.
  - [web-sprints.md](web-sprints.md): a one-line pointer to this file.

**Done when:** every page uses the new look, golden paths and axe checks pass, and the docs describe the app as it is.

**Done, 2026-12-30:**
- **Restyle:** the other pages already used the R0 tokens. The pass fixed what didn't match the new screens:
  - text inputs lost a shadcn `dark:bg-input/30` that made them nearly invisible on cards;
  - the selected segment of `SegmentedControl` is a solid primary pill everywhere, not a card-coloured pill that read darker than its track in dark mode;
  - `Panel` and `ChartCard` titles are semibold foreground, like the new cards;
  - core icons (`CoreIcon`) and habit-type icons on Cores are circles everywhere;
  - the habit page's "Last 14 days" rows show the day's mark.
- **Accessibility:**
  - `@axe-core/playwright` (~4.14.1) checks Today and Logs against WCAG 2 A/AA in light and dark.
  - It found one real failure: the streak orange in light was 3.59:1, so it's now orange-700. Dark mode keeps orange-400.
- **Playwright:**
  - `e2e/logs.spec.ts` pages back and forth, writes today's note, adds and ticks a to-do, reloads, flips yesterday's mark and checks Today agrees.
  - `e2e/today.spec.ts` covers the note, the week card and the to-do card. To-do checkboxes are clicked and then checked with `toBeChecked()`, because the optimistic tick waits for an in-flight list fetch to be cancelled.
- **Performance:** `MonthGrid` holds the one `useSetDay` and memoises its rows (`MonthRow` with a by-object comparison of its days). The optimistic update keeps every unchanged day's object, so one edit redraws one row. The column metadata is kept stable through a JSON key.
- **Docs:** the plan and the backend architecture doc describe notes, to-dos, the calendar and the new Today and Logs. `web-sprints.md` points here.

---

## 4. Verification (every phase)

- `pnpm typecheck && pnpm lint && pnpm test`: shared, API (Testcontainers) and web.
- `pnpm test:e2e` from R4 on.
- Manually, on the seeded demo user (`pnpm --filter @notch/api seed`):
  - Compare Today and Logs side by side with the PDFs, in dark and light, at 360/768/1280 px.
  - Edit a mark from 6 days ago (allowed) and from 7 days ago (locked).
  - Write a note on a future date.
  - Tick a to-do on Today and see it struck through on Logs.
- Migrations: `prisma migrate diff` shows no drift. Each new migration is applied to a copy of production-shaped data before deploy (as done for `remove_levels`).
