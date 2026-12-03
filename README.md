# Study Grove

A responsive study companion built with React, TypeScript, and Vite. Includes a Pomodoro timer, persistent learning statistics, optional weekly study goals, external music-service links, demo friends, and light/dark themes. No backend, credentials, or paid services are required.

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
- Today and week totals include finalized complete and incomplete focus sessions. The active session is shown separately. Completed-session count and average include completed focus sessions only and cover all time.
- Weeks start Monday in the browser's local timezone. Focus intervals crossing midnight are split between dates; calendar arithmetic handles daylight-saving boundaries.
- Weekly goals are optional and can be created or edited in fractional hours in the Weekly Goal panel below the statistics cards. Only finalized focus time counts, using the same weekly total as learning statistics. The panel shows studied and remaining time, a whole percentage rounded down and capped at 100%, and an achievement message at the exact target. Duration labels use the existing whole-minute formatting (`<1 min` for a positive duration below one minute).
- Goal edits apply immediately. Weekly progress rolls over at local Monday midnight while the target and historical records remain. Updates occur within one second while the page executes or on the first reconciliation after resuming. Positive finite hours must round to a safe positive number of milliseconds; unsupported values leave the saved goal unchanged.
- Settings, timer, study records, weekly goal, theme, and selected music provider are stored under the versioned `study-grove:v1` localStorage key. Running timers continue to their original deadline while the page is closed. Paused timers stay paused. Legacy saves without a goal retain their data with an unset target. Invalid goal-only data clears the goal with a warning and preserves valid history and other settings. Other invalid/unavailable storage shows a warning and falls back to a usable in-memory state.
- Music opens Spotify, YouTube Music, or Apple Music in a new tab. Friends are explicitly labeled demo data; their statuses are illustrative.

## Architecture

`src/features/timer/model.ts` contains pure timer transitions and accounting. `src/features/statistics/model.ts` performs local-calendar aggregation. `src/features/goals/model.ts` validates targets and derives progress from the existing weekly total; no separate progress counter is persisted. `src/lib/storage/` validates versioned data and handles persistence failures. `src/app/useStudy.ts` connects the domain to React, saves meaningful changes, and reconciles on periodic ticks, tab visibility changes, and window focus. Display ticks do not write storage. Feature panels compose the dashboard, and the friends source is isolated for a future real-time adapter.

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

Weekly Goals Writer verification: clean dependency installation, lint, application and browser TypeScript checks, 75 unit/composition tests, production build, and 40 Chromium browser tests pass. Browser coverage includes 25 weekly-goal workflows and the 15 existing regression workflows. Weekly Goal screenshots were inspected in both themes at all three required widths. See the current handoff for background-tab smoke evidence and remaining limitations. No independent review is claimed.

## MVP limits

- Use one tab for timer control. Concurrent tabs have no ownership or synchronization policy.
- Browser storage has no cross-device sync or backup; clearing site data removes progress.
- Device-clock or timezone changes can affect accounting. Negative elapsed time is clamped, and resumed intervals cannot overlap earlier intervals. Timestamp corrections cannot reconstruct real elapsed time.
- Timers reconcile when the page executes again; no background notifications or server jobs run while it is closed.
- No authentication, live social synchronization, or embedded music playback is included.

The approved requirements are preserved in [PLANNER_SPEC.md](PLANNER_SPEC.md) and [WEEKLY_GOALS_SPEC.md](WEEKLY_GOALS_SPEC.md). The current implementation handoff is in [review/WEEKLY_GOALS_HANDOFF.md](review/WEEKLY_GOALS_HANDOFF.md); [review/WRITER_HANDOFF.md](review/WRITER_HANDOFF.md) preserves the original dashboard handoff.
