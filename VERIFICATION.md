# Verification — 17 November 2026

Verified locally on Windows with Node.js 24, PostgreSQL 18.6, Next.js 16.4.6 and Prisma 7.10.1. CI is configured separately for Node.js 22 and PostgreSQL 17; the hosted CI workflow has not been run from this workspace.

| Check | Result |
| --- | --- |
| Lint | Passed |
| TypeScript | Passed |
| Rules, scoring and presentation | 33 tests passed |
| Production build | Passed |
| Browser classroom rehearsal | Passed in Chrome |
| Concurrent distinct orders and duplicate request replay | Passed |
| Concurrent round close | Passed |
| Authorization, revocation and other-room access | Passed |
| Responsive layout | Desktop and 390px phone captures inspected; no horizontal page overflow |
| 60 polling clients across two rooms | Passed; latest p95 1,735ms across 180 state requests |
| Backup and restoration | Passed: 19 records across 13 tables, including an exactly restored completed game snapshot, scoring summary, events and treaty relationships |
| Production dependency audit | Zero vulnerabilities |

The load fixture uses two participating countries per room and HTTP polling clients, not 60 rendered browser pages. It validates the stated synchronization threshold under that local workload; it is not a hosted production benchmark.

The development dependency audit still reports seven moderate findings through ESLint's transitive minimatch dependency. Compatible automatic fixes did not resolve them. They are excluded from the production audit.

No production database was modified and no cloud resource was provisioned. Vercel/Neon connection, production environment configuration, hosted migration and a real classroom pilot remain deployment steps. The legacy Python game and local SQLite database are preserved.

## Learning-interface update

- All 26 original Rules v2 checks and 7 new presentation/practice checks pass (33 total).
- The browser suite now also checks the opening mission, country briefing acknowledgment, practice with zero real command requests, incoming offers on two teammate devices, browser-local notification read state, and preservation of an unfinished decision after reviewing an offer.
- Desktop and phone captures were inspected. Decision category navigation limits the number of cards shown at once. Full resource names replace abbreviations in player-facing labels and explanations.
- Original period-style illustrations were generated with the built-in imagegen tool, optimized into eight local WebP assets, and inspected together. Prompts are recorded in `docs/art-prompts.md`.
- The English/Japanese narration and NotebookLM source documents match the practice example’s actual costs and round score.
- A live student pilot has not been performed; browser walkthroughs verify the intended tasks, not measured learning outcomes.

Latest redesign verification: all four browser scenarios passed, including a proposal arriving while the student is scrolled down; the sticky alert remained on screen. The production build passed after these changes. No database migration was introduced.

## Polling performance update (10 December 2026)

Measured on one Windows machine with a production build (`next build` + `next start`), a local PostgreSQL 18 fixture and the load generator on the same machine. 60 clients (two teams' cookies) poll every 2.5 s for 30 s against a realistic round-9 state of 14 teams (169 KB stored, 156 KB per team view; 9 rounds, 194 commands). "+ writes" adds a teacher adjustment twice a second. "Burst" is 60 requests at the same instant, three times. This is not a hosted benchmark: there is no network latency to the database, so database-transfer savings are not visible in the timings.

| Measure | Before | After |
| --- | --- | --- |
| Steady polling p50 / p95 | 147 ms / 528 ms | 21 ms / 59 ms |
| Polling with 2 writes/s p50 / p95 | 159 ms / 422 ms | 33 ms / 78 ms |
| Burst of 60 p50 / p95 | 1,049 ms / 1,852 ms | 826 ms / 1,001 ms |
| Downloaded by 60 clients in 30 s | 110 MB (156 KB per poll) | 9.2 MB (13 KB per poll) |
| Polls answered without reading the game state | 0 of 719 | 658 of 718 |

Lock-free reads alone (an old-style client sending no cursor) gave steady p95 96 ms and burst p95 1,078 ms with unchanged payloads, so the latency gain comes from removing the lock and the bandwidth gain from the cursor. The bursts remain limited by Node and the five-connection database pool. The 60-client test in `e2e/load.spec.ts` runs against the dev server with a tiny game and measured 1.8 s before and 1.9 s after; in dev mode it is CPU-bound and does not reflect this change.

`e2e/polling.spec.ts` now covers unchanged and delta replies, cursor invalidation when a team joins, access checks before the shortcut, command replies carrying the room, and settling an expired round from a poll. Removing the version bump on join makes it fail. Unit tests in `tests/sync.test.ts` replay whole games for three viewers and check that a client applying only the replies always equals a full download, including across private events.

