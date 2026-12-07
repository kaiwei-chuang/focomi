# Study Grove

A responsive study companion built with React, TypeScript, and Vite. Includes a Pomodoro timer with session goals, reflections and history, persistent learning statistics, external music-service links, demo friends, and light/dark themes. No backend, credentials, or paid services are required.

## Run locally

Use Node.js 22.12+ or 24+ and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. For a production preview, run `npm run build` and `npm run preview`.

## Behavior

- Focus defaults to 25 minutes; breaks default to 5. Set whole minutes from 1–180 for focus and 1–60 for breaks. Running and paused sessions retain their original lengths. Changes update a ready timer and apply to subsequent sessions, including a reset.
- Start, pause, resume, and reset work in both phases. Remaining time comes from timestamps, so delayed background callbacks do not accumulate timer drift.
- Finishing a phase prepares the next phase and waits for Start. Time after the original deadline never creates extra study sessions.
- Reset saves accrued focus time as an incomplete record. Resetting a break or an untouched timer creates no study record. Paused time and breaks never count as study time.
- Optionally enter a session goal (up to 140 characters) before starting focus. Start trims whitespace; a blank goal is allowed. The goal stays visible while running or paused, including after reload. Changing ready-session lengths preserves the goal; Reset clears it.
- On focus completion, the session is saved immediately and a nonblocking review becomes available. For sessions with goals, explicitly choose Completed, Partially Completed, or Not Completed. Add an optional reflection of up to 500 characters, then Save reflection. Sessions without goals support reflection-only reviews. Goal outcomes do not change timer completion or statistics.
- Pending reviews survive refresh and later focus/break sessions. Unsaved outcome selections and reflection text are temporary until Save reflection. Review sessions from the completion notice or scroll to the review panel.
- Session history shows the newest 10 completed focus sessions with their goal (or No goal set), duration, completion time, outcome, and saved reflection. Show older reveals 10 more at a time; all records are retained. Cancelled sessions stay out of completed history. Existing records appear without retroactive review requests.
- Today and week totals include finalized complete and incomplete focus sessions. The active session is shown separately. Completed-session count and average include completed focus sessions only and cover all time.
- Weeks start Monday in the browser's local timezone. Focus intervals crossing midnight are split between dates; calendar arithmetic handles daylight-saving boundaries.
- Settings, timer, study records, theme, and selected music provider are stored under the versioned `study-grove:v1` localStorage key. Running timers continue to their original deadline while the page is closed. Paused timers stay paused. Invalid/unavailable storage shows a warning and falls back to a usable in-memory state.
- Music opens Spotify, YouTube Music, or Apple Music in a new tab. Friends are explicitly labeled demo data; their statuses are illustrative.

## Architecture

`src/features/timer/model.ts` contains pure timer transitions, goal/review actions, and accounting. `src/features/sessions/` renders reviews and completed history. `src/features/statistics/model.ts` performs local-calendar aggregation. `src/lib/storage/` validates versioned data and handles persistence failures. `src/app/useStudy.ts` connects the domain to React, saves meaningful changes, and reconciles on periodic ticks, tab visibility changes, and window focus. Display ticks do not write storage. Feature panels compose the dashboard, and the friends source is isolated for a future real-time adapter.

Session metadata extends the existing v1 schema: optional `goal`, optional `completedAt` (the final running interval's end), and optional `review`. An absent review identifies legacy records, `null` identifies a pending review, and `{ outcome, reflection }` identifies a saved review. No-goal reviews use `outcome: null`. Completion uses stable timer IDs; review submissions update records by ID and never append sessions. Existing v1 records, partial-session accounting, and the storage key are preserved.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run typecheck:e2e
npm run test:e2e
```

`npm run check` runs all checks after dependencies and Chromium are installed. Unit tests use the America/New_York timezone to exercise spring and fall clock changes independently of the machine timezone. Browser tests control time instead of waiting through study sessions. They cover controls, persistence, background recovery, settings, preferences, storage failures, keyboard operation, and screenshots at 360px, 768px, and 1440px in both themes.

Writer verification for Goals & Reflection: `npm ci`, Chromium installation, and `npm run check` succeed. This covers lint, application/browser TypeScript checks, 55 unit/composition tests, production build, and 25 Chromium browser workflows. The browser suite covers each goal outcome, no-goal reviews, refresh recovery, cancellations, multiple pending reviews, legacy history pagination, keyboard operation, unavailable storage, and visibility/window-focus recovery. Pending and saved history screenshots were generated at all six viewport/theme combinations; Writer inspected the layouts for readability and overflow.

The verification follow-up also passed two real native hidden-tab tests against the production build: normal hidden execution and a confirmed execution pause across the deadline. Both recovered one deadline-correct record and preserved its reflection through repeated reloads. The tests disconnect Playwright during the hidden interval to release its focus emulation, and verify the browser's real hidden/visible states and trusted visibility events. Commands, raw results, environment, source identity and remaining scope limits are recorded in [review/VERIFICATION_REPORT.md](review/VERIFICATION_REPORT.md). No independent review approval is claimed.

## MVP limits

- Use one tab for timer control. Concurrent tabs have no ownership or synchronization policy.
- Browser storage has no cross-device sync or backup; clearing site data removes progress.
- Device-clock or timezone changes can affect accounting. Negative elapsed time is clamped, and resumed intervals cannot overlap earlier intervals. Timestamp corrections cannot reconstruct real elapsed time.
- Timers reconcile when the page executes again; no background notifications or server jobs run while it is closed.
- No authentication, live social synchronization, or embedded music playback is included.

The original approved requirements are preserved in [PLANNER_SPEC.md](PLANNER_SPEC.md). The approved feature plan is in [FOCUS_SESSION_SPEC.md](FOCUS_SESSION_SPEC.md), and its Reviewer handoff is in [review/FOCUS_SESSION_WRITER_HANDOFF.md](review/FOCUS_SESSION_WRITER_HANDOFF.md). The original dashboard handoff remains in [review/WRITER_HANDOFF.md](review/WRITER_HANDOFF.md).
