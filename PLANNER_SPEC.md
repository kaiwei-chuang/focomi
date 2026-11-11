# Planner specification

Status: approved by the user on November 11, 2026. The original proposal below is preserved for review.

Recovered from the original Planner session on November 11, 2026. The Planner handoff omitted this detailed proposal.

The workspace is empty: there is no application, test setup, Git repository, or applicable `AGENTS.md`. No files were changed. Everything below is proposed for approval.

1. **Feature goal and scope**

   Build a responsive study dashboard with four MVP features:

   - Pomodoro timer with configurable focus and break durations.
   - Persistent study statistics and a seven-day activity chart.
   - Music selection with external links to Spotify, YouTube Music, and Apple Music.
   - A clearly labeled mock friends panel showing Studying, On Break, and Offline.

   Include light/dark themes, keyboard accessibility, and mobile layouts. Exclude authentication, backend services, actual friend synchronization, embedded music playback, and deployment.

2. **Acceptance criteria**

   | Area | Proposed testable behavior |
   |---|---|
   | Timer controls | Start, pause, resume, and reset work in both focus and break phases. Phase and running/paused/ready state are explicit. |
   | Configuration | Defaults are 25-minute focus and 5-minute break. Accept whole minutes: focus 1–180, break 1–60. Changes apply to the next session; an active session keeps its original duration. |
   | Time accounting | Only running focus time counts. Paused time and breaks contribute zero study time. |
   | Background behavior | Remaining time derives from timestamps, rather than counting interval callbacks. On returning to the tab, the display reconciles within one second of execution resuming. |
   | Phase completion | A completed focus session is recorded once. The next phase waits for an explicit Start; unattended time cannot create additional sessions. |
   | Reset | Reset saves accrued focus time as an incomplete session, then restores the current phase’s full duration. Incomplete sessions do not increase the completed-session count. |
   | Reload recovery | Restore settings, theme, records, and timer state. A running timer continues until its original deadline; a paused timer stays paused. Expired focus sessions finalize once. |
   | Statistics | Show completed-session count, today’s study time, this week’s study time, and average completed focus-session duration. Totals include finalized complete and incomplete sessions; current unfinalized focus time is displayed separately. |
   | Calendar rules | Use the browser’s local timezone and a Monday-start week. Allocate study intervals crossing midnight to their respective days. Empty statistics show zero totals and an unavailable average. |
   | Persistence | Records survive reloads. Invalid or unavailable storage does not crash the app; show a clear persistence warning when necessary. |
   | Music and friends | Each service opens its correct external website. Remember the selected service. Label friends as demo data and include all three statuses with text labels. |
   | Presentation | Support light/dark themes, keyboard operation, visible focus indicators, readable contrast, reduced motion, and layouts without horizontal overflow at 360px, 768px, and 1440px. |

3. **Affected components and proposed architecture**

   Use **React, TypeScript, and Vite**, with ordinary CSS and CSS variables. A client-side application fits this MVP without requiring server rendering or a backend. Vite provides the development server and production build. [Vite documentation](https://vite.dev/guide/)

   Proposed structure:

   | Component/module | Responsibility |
   |---|---|
   | `src/app/` | Dashboard composition, application state, theme |
   | `src/features/timer/` | Timer controls, configuration, pure timer transitions |
   | `src/features/statistics/` | Session records, calendar aggregation, accessible chart |
   | `src/features/music/` | Provider metadata, selection, external links |
   | `src/features/friends/` | Typed friend statuses and isolated mock data source |
   | `src/lib/storage/` | Versioned persistence, validation, recovery |
   | `tests/` | Browser workflows and reload verification |

   Keep timer calculations and statistics independent of React. Store active focus intervals so pauses and calendar boundaries can be calculated accurately. Persist meaningful state transitions rather than every display tick. Give sessions stable IDs to prevent duplicate finalization.

   Use React state/reducers without an additional state library. Use a small CSS/SVG chart without a charting dependency. Browser-local persistence uses `localStorage`, which persists across browser sessions but can be unavailable. [MDN documentation](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)

4. **Implementation plan**

   After explicit approval, Writer should:

   1. Scaffold the TypeScript application, scripts, and test tooling.
   2. Implement timer transitions, timestamp reconciliation, and session accounting with unit tests.
   3. Add persistence and reload recovery.
   4. Implement statistics aggregation and activity visualization.
   5. Build the responsive dashboard, themes, music selector, and mock friends panel.
   6. Complete accessibility checks and browser workflow tests.
   7. Document local setup, behavior, limitations, and verification results; provide a complete reviewable diff.

   An Independent Reviewer then reviews the diff against the approved criteria, returns actionable findings, and verifies any fixes before final human acceptance. No commits, pushes, or deployment are included.

5. **Verification strategy**

   Use **Vitest** for deterministic timer/statistics tests and **Playwright** for browser workflows. [Vitest documentation](https://vitest.dev/guide/), [Playwright documentation](https://playwright.dev/docs/intro)

   Cover:

   - Pause/resume accounting, repeated controls, resets, and break exclusion.
   - Delayed callbacks, expired timers, reload recovery, and duplicate completion prevention.
   - Midnight, week boundaries, daylight-saving transitions, and empty statistics.
   - Corrupt storage and failed persistence.
   - Theme persistence, external service links, and demo labels.
   - Keyboard navigation and representative mobile/desktop layouts.

   Required checks: TypeScript checking, linting, unit tests, browser tests, and production build. Browser tests should control time instead of waiting through actual study sessions. Manually inspect both themes and real background-tab recovery.

6. **Risks and unresolved decisions**

   Approval is needed for the proposed reset policy, statistics definitions, Monday-start week, and timer continuation while the page is closed. These are product choices rather than requirements already settled by the request.

   Additional limits and dependencies:

   - Propose single-tab timer operation for the MVP; simultaneous control from multiple tabs needs a separate ownership policy.
   - Device-clock or timezone changes can affect timestamp calculations; clamp invalid elapsed values and document this limitation.
   - Browser storage provides no cross-device synchronization or backup.
   - Writer needs a writable workspace and dependency-install access; the current environment is read-only.
   - With no Git baseline, the review handoff must include every created file in a reviewable patch.

**Do you approve this plan, including the proposed behavior and MVP limits, for Writer implementation?** This pipeline explicitly requires human plan approval, so implementation remains paused.
