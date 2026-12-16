# Verification log

A dated record of what was tested, how, and what is still untested. The current (Firebase) entry comes first; older entries follow. To run the same checks yourself, see [Testing](docs/technical.md#testing).

> **Which database?** The app moved from PostgreSQL (with Prisma and Better Auth) to Firebase on 16 December 2026. Only the first entry describes the current Firebase setup. The entries under [Before the Firebase migration](#before-the-firebase-migration) describe the earlier database; their rule, interface and browser results still apply, but their database, sign-in and speed numbers do not.

## Firebase verification — 16 December 2026

Local Windows tests used Node.js 24, Next.js 16, Chrome, the Firestore emulator and the Firebase Authentication emulator. All 154 unit tests and 22 classroom Playwright cases passed. Two additional Firebase cases passed in a separate run. They checked the teacher claim, password changes, sign-out, direct database access restrictions, version notifications and room deletion.

The 30-device test used ten teams over nine accelerated rounds. It covered concurrent enrollment, leader transfer, private offers, retries and shared results. With 60 polling clients across two rooms, the local 95th percentile was 3,128 ms. These measurements cover the local emulator setup. A hosted rehearsal and a physical classroom pilot are pending.

## Before the Firebase migration

Oldest first.

### First database verification — 17 November 2026

Verified locally on Windows with Node.js 24, PostgreSQL 18.6, Next.js 16.4.6 and Prisma 7.10.1. CI is configured separately for Node.js 22 and PostgreSQL 17; the hosted CI workflow has not been run from this workspace.

| Check                                                   | Result                                                                                                                                       |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint                                                    | Passed                                                                                                                                       |
| TypeScript                                              | Passed                                                                                                                                       |
| Rules, scoring and presentation                         | 33 tests passed                                                                                                                              |
| Production build                                        | Passed                                                                                                                                       |
| Browser classroom rehearsal                             | Passed in Chrome                                                                                                                             |
| Concurrent distinct orders and duplicate request replay | Passed                                                                                                                                       |
| Concurrent round close                                  | Passed                                                                                                                                       |
| Authorization, revocation and other-room access         | Passed                                                                                                                                       |
| Responsive layout                                       | Desktop and 390px phone captures inspected; no horizontal page overflow                                                                      |
| 60 polling clients across two rooms                     | Passed; latest p95 1,735ms across 180 state requests                                                                                         |
| Backup and restoration                                  | Passed: 19 records across 13 tables, including an exactly restored completed game snapshot, scoring summary, events and treaty relationships |
| Production dependency audit                             | Zero vulnerabilities                                                                                                                         |

The load fixture uses two participating countries per room and HTTP polling clients, not 60 rendered browser pages. It validates the stated synchronization threshold under that local workload; it is not a hosted production benchmark.

The development dependency audit still reports seven moderate findings through ESLint's transitive minimatch dependency. Compatible automatic fixes did not resolve them. They are excluded from the production audit.

No production database was modified and no cloud resource was provisioned. Vercel/Neon connection, production environment configuration, hosted migration and a real classroom pilot remain deployment steps. The legacy Python game and local SQLite database are preserved.

### Learning-interface update

- All 26 original Rules v2 checks and 7 new presentation/practice checks pass (33 total).
- The browser suite now also checks the opening mission, country briefing acknowledgment, practice with zero real command requests, incoming offers on two teammate devices, browser-local notification read state, and preservation of an unfinished decision after reviewing an offer.
- Desktop and phone captures were inspected. Decision category navigation limits the number of cards shown at once. Full resource names replace abbreviations in player-facing labels and explanations.
- Original period-style illustrations were generated with the built-in imagegen tool, optimized into eight local WebP assets, and inspected together. Prompts are recorded in `docs/art-prompts.md`.
- The English/Japanese narration and NotebookLM source documents match the practice example’s actual costs and round score.
- A live student pilot has not been performed; browser walkthroughs verify the intended tasks, not measured learning outcomes.

Latest redesign verification: all four browser scenarios passed, including a proposal arriving while the student is scrolled down; the sticky alert remained on screen. The production build passed after these changes. No database migration was introduced.

### Polling performance update (10 December 2026)

Measured on one Windows machine with a production build (`next build` + `next start`), a local PostgreSQL 18 fixture and the load generator on the same machine. 60 clients (two teams' cookies) poll every 2.5 s for 30 s against a realistic round-9 state of 14 teams (169 KB stored, 156 KB per team view; 9 rounds, 194 commands). "+ writes" adds a teacher adjustment twice a second. "Burst" is 60 requests at the same instant, three times. This is not a hosted benchmark: there is no network latency to the database, so database-transfer savings are not visible in the timings.

| Measure                                       | Before                   | After                   |
| --------------------------------------------- | ------------------------ | ----------------------- |
| Steady polling p50 / p95                      | 147 ms / 528 ms          | 21 ms / 59 ms           |
| Polling with 2 writes/s p50 / p95             | 159 ms / 422 ms          | 33 ms / 78 ms           |
| Burst of 60 p50 / p95                         | 1,049 ms / 1,852 ms      | 826 ms / 1,001 ms       |
| Downloaded by 60 clients in 30 s              | 110 MB (156 KB per poll) | 9.2 MB (13 KB per poll) |
| Polls answered without reading the game state | 0 of 719                 | 658 of 718              |

Lock-free reads alone (an old-style client sending no cursor) gave steady p95 96 ms and burst p95 1,078 ms with unchanged payloads, so the latency gain comes from removing the lock and the bandwidth gain from the cursor. The bursts remain limited by Node and the five-connection database pool. The 60-client test in `e2e/load.spec.ts` runs against the dev server with a tiny game and measured 1.8 s before and 1.9 s after; in dev mode it is CPU-bound and does not reflect this change.

`e2e/polling.spec.ts` now covers unchanged and delta replies, cursor invalidation when a team joins, access checks before the shortcut, command replies carrying the room, and settling an expired round from a poll. Removing the version bump on join makes it fail. Unit tests in `tests/sync.test.ts` replay whole games for three viewers and check that a client applying only the replies always equals a full download, including across private events.

### Rules v3 update (11 December 2026)

Locally on Windows with Chrome, an embedded PostgreSQL test server, and the dev server for the browser tests. These numbers are for Rules v3 merged with the game-review changes (`docs/game-review-plan.md`); where both branches fixed the same problem, the review pass's version is kept.

| Check                        | Result                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| Unit tests                   | 79 passed after merging the game-review work (18 of them are in `tests/rules-v3.test.ts`) |
| TypeScript, ESLint, Prettier | Passed                                                                                    |
| Production build             | Passed                                                                                    |
| Browser suite                | 9 of 9 passed, including `e2e/tension.spec.ts` and the ten-team room                      |

What the new tests cover: upgrading a saved v2 state without phantom changes; one attack per country per round and the reset at the next start; the reduced damage and loot; every tension rule, its limits and the general-war announcement happening once; the final peace bonus in all three bands (and for occupied or non-final cases); each of the eight new special powers, including China's under occupation and fortifications expiring; the attack-odds preview matching the engine over all 36 dice pairs with fortifications, Imperial Sphere and allies; secret sabotage as seen by a bystander, the target, the spy and the teacher; a caught spy being public; the sabotage and general-war notices. The browser test checks the gauge on two devices and on the projection board, the "different groups" note, the gauge falling after a trade between the UK and Germany, and the history line "World tension 3 → 2".

Mutation checks: making the spy's private event public, and removing the one-attack rule, each make exactly one test fail.

Not tested: a live class under the new numbers. The tension values, the peace bonus and the lower war damage are first estimates and should be tuned after a pilot. Games saved under v2 are upgraded in place when next opened, so they change rules mid-game; finish or archive running games before deploying. The 60-client polling test ran at p95 2.1 s in dev mode, as it did before this change (it is CPU-bound in dev and is not a production measurement).

### Rules v4, game updates and intro (11 December 2026)

Locally on Windows with Chromium, the embedded PostgreSQL test server and the dev server for the browser tests.

| Check                                        | Result                                                                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Unit tests                                   | 112 passed (33 new: `tests/rules-v4.test.ts`, `tests/outcome.test.ts`, `tests/recap.test.ts`, `tests/notices.test.ts`) |
| TypeScript, ESLint, Prettier (changed files) | Passed                                                                                                                 |
| Production build                             | Passed                                                                                                                 |
| Browser suite                                | 9 of 9 passed                                                                                                          |
| 60-client polling (dev mode)                 | p95 1.8 s, as before                                                                                                   |

What the new tests cover: an offer holding an action and every way it is freed (decline, cancel, round close) or spent (accept); `ACTIONS_HELD` for orders and acceptances; round progress counting held actions; occupied countries trading both ways but not allying; an occupation cancelling alliance offers only; the battle record and its history title; the tribute history entry; who acted, without naming a secret spy; a v3 save continuing under v4; the result card for every kind of command; the round recap measured from the starting values or the previous close, with points during play apart from the close award and the final peace bonus; which notices become centre cards, the defender's card either way, an ally leaving, a teammate's decision, tension changing zone, the teacher's "every team has finished" card, time warnings, the projector showing only what happened after it opened, and the centre-card queue keeping a team's own result and the round's news.

Browser-suite changes: a `dismissAlerts` helper closes centre cards and the screen tour before a test clicks on a student page; the usability test walks the six practice steps, checks the round's news card against the world event ribbon and the "Alliance formed" result card, and checks that dismissed cards stay closed after a reload. Two test-harness problems surfaced and were fixed in the tests, not the app: the tension test assumed tension 3 after the round starts, but a random PEACE world event lowers it to 2 (it now reads the actual value); and faster lobby polling made specs finish sooner, so their teacher sign-ins from localhost hit Better Auth's limit of 3 per 10 seconds (`signInTeacher` in `e2e/auth.ts` now waits as the server asks and retries).

A phone check (390 × 844) found the always-visible world event ribbon and the new header pushing the first decision card below the first screen (1,096 px). On phones the ribbon now shows the event's name and its effect on your country (the full description is on the round's news card), the timer and action dots share a row, the header no longer repeats "Round in progress" while the clock runs, and the "Your decisions" heading is visually hidden. The first card now starts at about 807 px in a one-round room.

Not tested: a live class. Sound and vibration were not checked on real phones, and the screen tour and centre cards were checked in Chromium only. Games saved under v3 are upgraded in place when next opened; deploy between classes, as a team with an offer pending would suddenly have an action held.

### Treaty replies and event kinds (11 December 2026)

A review found the treaty-reply cards guessing why an offer was cancelled from who was occupied at the time they were drawn. Since occupied teams can trade (v4) this went wrong: a team cancelling its own trade offer to an occupied country was told its "alliance offer" had ended through an occupation, an occupied team withdrawing a trade offer was reported the same way, and an occupied country was told the sender had "withdrawn" an alliance offer that the occupation had cancelled. An occupation now records itself on the offers it cancels (`endedByOccupation`). Liberations and oil finds now carry their own event kind instead of being recognised by their English wording.

| Check                                        | Result                                                                                                                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests                                   | 120 passed (8 new in `tests/event-kinds.test.ts`)                                                                                                                                                                             |
| TypeScript, ESLint, Prettier (changed files) | Passed                                                                                                                                                                                                                        |
| Production build                             | Passed                                                                                                                                                                                                                        |
| Browser suite                                | 8 of 9 passed in the full run. The 60-client polling test failed when the machine stalled (17 minutes for a test whose round lasts 60 seconds, so the round had ended); run again on its own it passed, p95 2.2 s in dev mode |

What the new tests cover: each of the three wrong cards above; both sides of an alliance offer ended by an occupation, whichever side was occupied; the reason surviving the country's later liberation; the liberation event's kind, target and history title in both languages, the attacker's result card, the projector card and the teammate card; the oil event's kind and that the projector still shows the world event, not the oil find, as the round's news; and events saved without a kind getting one on load, with every other event left unchanged. All eight fail against the previous code.

Not covered: offers cancelled by an occupation before this change carry no reason, so a team that receives one is still told the sender withdrew it. Replies only show for the current round, so this affects at most a round in progress during the deploy.

### Review leftovers (11 December 2026)

The rest of the review's list, with no rule changes:

- **Point values from the rules.** The liberation bonus is now `WAR_RESULT.liberationPoints`, used by the engine, the result card and Help. The projector's battle cards read `WAR_RESULT.victoryPoints` and `defenderPoints`.
- **Ideology checks against the enum.** The dossier's "ally bonus out of reach" note compared ideology names with `.includes("Liberal")`. It now uses `allyBonusOutOfReach` (presentation.ts), which compares against `Ideology` and the new `ALLIES_FOR_BONUS` that scoring also uses.
- **Alliance result card.** It decided between "Alliance formed" and "Trade agreed" by whether political power rose, so an alliance at 15 political power was called a trade. It now reads the offer's type.
- **The acting team from the data.** History titles took the team from the message text. Events saved before Rules v4 now get their `actor` once, on load, and only when the message starts with a country in the game. Events that hide their team have no command and never get one.

| Check                                        | Result                                                 |
| -------------------------------------------- | ------------------------------------------------------ |
| Unit tests                                   | 124 passed (4 new)                                     |
| TypeScript, ESLint, Prettier (changed files) | Passed                                                 |
| Production build                             | Passed                                                 |
| Browser suite                                | 9 of 9 passed; 60-client polling p95 1.5 s in dev mode |

The new tests for the liberation points, the restored acting teams, the dossier helper and the alliance card fail against the previous code. The projector test passes on both, because the old hard-coded numbers equal today's rules; it is there to catch them drifting apart.

### CSS clean-up and formatting (11 December 2026)

`src/app/globals.css` lost the styles nothing used (2,298 → 2,157 lines; compiled, before minifying, 47.5 KB → 41.5 KB):

- **Old screens.** Rules for classes no page renders any more: `.roundbar`, `.tabs`, `.chips`, `.hero`, `.workspace`, `.connection`, `.event`, `.points`, `.proposal`, `.stream`, `.news`, `.winner`, `.result-panel` and `.result-changes`.
- **Overridden values.** Declarations that a later rule always replaced: the first theme's page background and font, button and `.primary` colours, heading letter-spacing, `.eyebrow` colour, table `white-space`, the `details` margin and three phone-layout values. Also the unused variables `--bg`, `--panel`, `--paper` and `--teal`. The print rule's white page background was one of these: the later page background always won, so printing looks as before.
- **Tailwind.** Only its reset (preflight) is imported now. The app styles everything by hand; the few utility classes Tailwind generated came from ordinary words in the source, such as `hidden` and `table`.

Formatting: a new `.gitattributes` makes Git check text files out with LF line endings, which Prettier expects. On Windows `core.autocrlf` had left 55 files with CRLF; their stored contents do not change. Prettier then fixed the five files it flagged: table padding in three Markdown files, spacing in `vercel.json`, and `next.config.ts`, which lost its empty placeholder comment.

| Check                                        | Result                                                 |
| -------------------------------------------- | ------------------------------------------------------ |
| Same computed styles, old and new CSS        | 183 screen states; no difference inside `<body>`       |
| Unit tests                                   | 124 passed                                             |
| TypeScript, ESLint, `npx prettier --check .` | Passed, for the whole repository                       |
| Production build                             | Passed                                                 |
| Browser suite                                | 9 of 9 passed; 60-client polling p95 2.8 s in dev mode |

How the style check worked: a scratch browser script played a full game. At each screen it replaced the page's stylesheet with the old and then the new compiled CSS, in one step so the page could not change in between. It then compared the computed style of every element and of its `::before`, `::after`, `::marker` and `::backdrop`. Screens covered: home, teacher sign-in and workspace, all six practice steps, Japanese, a join error, briefing, lobby, every tab, all six How to play slides, the news card, the screen tour, decisions, action reviews with odds, result and offer cards, diplomacy, paused, round close, final results and the projector in each phase. Each was checked at widths 1600, 1280, 880, 800 and 390 where they apply, plus print, reduced motion, a timer in its last seconds, and every element hovered and focused at once. The only differences were in `<html>` and the `<head>` elements, which are never drawn: they inherit a different font list, while `<body>` sets its own. Two reads of the same stylesheet agreed, and a 0.0001 change to paragraph line height was caught (48 and 108 differences), so the check does see small changes. Next's own build of the new CSS matched the one compared.

Not covered: Safari and Firefox (Chromium only), and hover on real touch devices.

### Screen tour and game-over card (12 December 2026)

- **Cards wait for the tour.** A centre card that arrived mid-tour, such as "Your country was attacked", used to close the tour, which later started again from step 1. Now, once the tour is on screen, centre cards wait until it ends, as the plan intended, and their sound waits with them.
- **The tour bubble stays on screen.** Found while testing the above: on step 3 the decision cards are taller than a laptop screen (measured from −31 to 752 px in a 720 px window). The bubble was drawn above them, entirely off screen (−376 to −40 px), so students saw the highlight but no text and no Next or Skip button; only Escape got them out. The bubble is now placed by its measured height (the bilingual one is about 340 px, not the 230 px the code assumed). It goes below the part, else above it, else over the part's lower edge, and always stays on screen (`bubbleTop` in `ScreenTour.tsx`).
- **Peace on the game-over card.** The card now says whether peace held. Calm or rising tension adds "Includes the +3 (or +1) peace bonus" with the final tension. Tension too high or general war says there was no bonus and why. Occupied countries are told the independent countries earned it but occupied ones do not.

| Check                                      | Result                                                           |
| ------------------------------------------ | ---------------------------------------------------------------- |
| Unit tests                                 | 132 passed (8 new)                                               |
| TypeScript, ESLint, `npm run format:check` | Passed                                                           |
| Production build                           | Passed                                                           |
| Browser suite                              | 11 of 11 passed (2 new); 60-client polling p95 1.2 s in dev mode |

The new browser test, run at laptop (1280×720) and phone (390×844) sizes, starts the tour, has another team attack mid-tour, and checks that the tour keeps its place, that no card opens, that every stop's bubble is fully on screen, and that the attack card appears once the tour ends. Against the previous code it failed at the first of these, when the attack card opened mid-tour. With the card fix alone it then failed at step 3, the off-screen bubble. The two game-over card tests fail against the previous code. The test for earlier rounds' cards, which must not mention peace, passes on both. Screenshots of step 3 at both sizes show the whole bubble with its buttons over the lower edge of the cards.

Not covered: Safari and real phones.

### Nine-round classroom rehearsal (13 December 2026)

142 unit tests passed along with the 16-test Playwright suite. An additional teacher swap test passed twice with a lost network reply. Type checking, lint and the production build passed. In the two-room test with 60 polling clients, 95% of requests finished within 2.86 seconds on the local rehearsal server.

The automated checks used a separate PostgreSQL database. The clock tests simulated all nine deadlines and all eight recaps. The browser suite included an automatic recap and accelerated other rounds through teacher commands. It covered 16 and 25 student sessions, both practice decisions for all 14 countries in unit tests, competing requests for the last seat, a replacement phone, offer privacy, leader changes, duplicate requests and matching results.

The phone and projection checks used browser viewport sizes. A full 52-minute real-time run, physical iPhone and Android checks, classroom Wi-Fi and back-row projector readability remain unverified.
