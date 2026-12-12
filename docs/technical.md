# Technical notes

The full technical reference for Can 1937 Go Right?: setup, rules details, data and security, deployment, backups and how the app works inside. The [README](../README.md) gives the plain-language overview.

Built with Next.js 16, React 19, Prisma 7, PostgreSQL and Better Auth.

## Local setup

Use Node.js 22.12+ (or a supported newer LTS) and PostgreSQL 17. From the repository root:

```powershell
Copy-Item .env.example .env
# Edit .env: PostgreSQL URL, unique random auth secret, public app URL.
npm ci
docker compose up -d
npm run db:migrate
$env:TEACHER_EMAIL = 'teacher@example.com'
$env:TEACHER_PASSWORD = 'a-unique-password-at-least-12-characters'
npm run teacher:setup
Remove-Item Env:TEACHER_PASSWORD
npm run dev
```

Open http://localhost:3000. Public registration is disabled. `teacher:setup` creates an account or resets an existing account's password and revokes its sessions. Teachers can also change passwords in their workspace. No email delivery service is required. Never save bootstrap passwords in committed files or deployment settings.

To test without Docker, `npm run test:db` starts a native PostgreSQL test server at port 55433. Set `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55433/postgres` in the shell that runs migrations, teacher setup, and the app. Run `npm run db:migrate` before setup. Each fixture run creates a new database directory under ignored `.test-postgres`; it is a development fixture, not the production database. Stop it with Ctrl+C. Data is retained for inspection.

## Classroom flow

1. Teacher signs in and creates a room (1–12 rounds, 60–900 seconds; defaults 9 and 420).
2. Teams join with a room code and country. Save the displayed team code; teammates use it to join the same country from another device.
3. Teacher starts with at least two claimed countries. Unclaimed countries are excluded. Joining closes; team rejoining continues.
4. Each country shares two orders per round. Students negotiate face to face and propose treaties through the app. Sending an offer holds one of the sender's orders until it is answered; resources are paid only when it is accepted.
5. Expiry closes and scores the round, then waits for the teacher's debrief. Pausing preserves remaining time. Closing early requires confirmation.
6. After the final round, review joint rankings, export CSV/JSON, archive, or create a fresh rematch.

Use the teacher tab to rotate team codes (revokes all that team's devices), remove a team before starting, adjust resources/VP with a reason, and control progression. Projection mode hides teacher controls and team secrets. It is a display mode on the authenticated teacher's browser, not an administrative access mechanism.

## Rules v4

The authoritative engine and bilingual action reference live in `src/lib/classroom.ts`. Country definitions and world events are in `src/lib/gameEngine.ts`. Costs, development probabilities, two shared orders, accepted treaties, occupation, liberation, tribute, world tension and scoring are covered by engine tests (`tests/rules.test.ts`, `tests/rules-v3.test.ts`, `tests/rules-v4.test.ts`). Trade and alliance acceptance has no dice roll. Invalid orders cost nothing; valid failed rolls spend an order. Accepted treaties spend one order for each side. A pending offer holds one of the sender's orders until it is answered, and expires at round close.

Occupied teams can rebuild, resist or trade. Every team earns survival VP; independent teams also earn ideology bonuses. Resource gains cap at 15; VP is uncapped. Results are immutable after finishing. Historical labels are simplified teaching abstractions.

### What changed in v4

- **Offers hold an action.** Sending a trade or alliance offer holds one of the sender's two orders until the other team answers. Accepting turns the held order into a spent one; a decline, a cancellation, an occupation that cancels an alliance offer, or the round closing frees it again. Nothing is stored for this: the held count is the number of the team's pending offers (`heldActions` and `actionsLeft` in `src/lib/classroom.ts`). An order or acceptance that only a held order blocks is refused with `ACTIONS_HELD`, which tells the team to cancel the offer. Round progress counts held orders, so a team waiting on its offer counts as finished.
- **Occupied teams can trade.** Occupation no longer blocks trade in either direction; it still blocks alliances. An occupation cancels the occupied country's pending alliance offers but leaves its trade offers open.
- **Event data for clearer notices.** Team commands record the acting country (`actor`), except where that would name a secret spy. A battle records attacker, defender, both totals, the winner, whether it occupied the defender and which alliances it ended (`battle`), and its history line names the winner. Tribute paid at round close is a public history entry with its resource changes (`kind: "TRIBUTE"`). A liberation (`kind: "LIBERATION"`) and an oil find (`kind: "OIL"`) have their own kind, with the country concerned in `target`, so no screen reads the English wording of an event. When a game is loaded, events saved before this get their kind, and events saved before v4 get their acting team, but never one that hides its team, such as a successful spy's sabotage. Point values shown to players (battle, defence and liberation) come from `WAR_RESULT` in `src/lib/rules.ts`. An accepted agreement's result card reads the agreement's type from the offer. An alliance offer cancelled by an occupation records the occupied country (`endedByOccupation`), so both teams are told the real reason, and a cancellation by the sender is only reported to the other team.
- **Upgrade in place.** The saved state's `rulesVersion` is now `classroom-v4`. Games saved under v2 or v3 are upgraded the next time they are read or changed. No database migration is needed. Deploy between classes, not while a round is running: a team with an offer pending when the new version arrives would suddenly have that order held.

### What changed in v3

- **World tension** is a shared track from 0 to 10, starting at 3. A war won adds 2, a war lost 1, a conquest 1 more, a caught spy 1 and a broken alliance 1. An accepted trade or alliance between different groups, and a PEACE event, each lower it by 1 (`TENSION` in `src/lib/rules.ts`). At 10, general war breaks out once: every independent country loses 1 Economy at the start of each later round and the peace bonus is lost. When the final round closes, tension 4 or less gives every independent country +3 VP, 5 to 7 gives +1, 8 or more gives 0. Occupied countries get no peace bonus. The meter shows in the header, on the World situation tab and on the projection board; a history entry shows "World tension X → Y" whenever an action moved it.
- **One attack per country per round.** A lost battle costs the loser 2 Economy and 2 Military (was 3 and 3), loot is at most 2, and the winner still earns 3 VP. A country with Military 3 now survives a first defeat.
- **Distinct special powers.** France (Maginot) and Czech (Fortify) raise defence until the end of next round; China gets +3 defence and regains independence at once if occupied (the only special usable while occupied); Poland +3 Military for 1 Economy; Spain lifts every resource below 3 to 3; Italy +3 Political power; Japan's next attack this round ignores the defender's allied support; Turkey gains 1 Economy on every accepted trade for the rest of the round. Active effects are stored in `state.effects` and shown in the country dossier and in the attack odds.
- **Secret sabotage.** A successful spy is not named: other teams see "UK suffered sabotage (−1 Economy)" and the spy's own resource changes are hidden from the event log; the target gets a notice. A failed spy is public ("Germany's agents were caught in UK") and raises tension by 1. Resource tables are public, so a careful student can still infer who paid for the action.
- **Upgrade in place.** The saved state's `rulesVersion` became `classroom-v3`. Games saved under v2 are upgraded with defaults (tension 3, no effects) the next time they are read or changed, so they continue under the new rules from that moment. Finish or archive running games before deploying this version. No database migration is needed.
- **Practice** is now a two-round game so its single closed round is not the final round and the peace bonus does not change the tutorial's three victory points.

## Persistence and trust boundary

A game's canonical state is a versioned JSON snapshot. Related teams, sessions, commands, events, completed rounds, alliances and treaty proposals have relational records. Every command, join, removal and round settlement locks its PostgreSQL game row in a transaction. Normalized relationship records and snapshots update atomically. This deliberately serializes a small classroom's game commands and works across Vercel instances. Plain state polls take no lock (see below).

Device tokens and team codes are stored as hashes. Country ownership comes from an HTTP-only cookie, never a URL or actor ID. Teacher sessions use Better Auth. State responses contain no credentials. Pending offers, and their declines and cancellations, are visible only to their two parties and the teacher, in both the offer list and the event history (`redactFor` in `src/lib/classroom.ts` decides this for every response). Accepted agreements and game outcomes are public within the room.

Commands carry a request UUID and intended round. Their result is persisted, so replay cannot spend resources twice. The browser retains an interrupted request in session storage and offers a safe retry. On an expired deadline, the next authorized room request settles the round once at the recorded deadline. With every browser offline, settlement is deferred until reconnection; expired orders still cannot execute. No cron or always-running timer is needed.

## Verification

```powershell
npm test
npm run typecheck
npm run lint
npm run format:check   # npm run format fixes what it reports
npm run build
# Requires a running, migrated PostgreSQL test database and bootstrapped teacher:
npx playwright install chromium
npm run test:e2e
```

The browser tests use `TEACHER_EMAIL` and `TEACHER_PASSWORD` against an isolated test database. They create and delete rehearsal rooms. Never point them at production. CI runs them against PostgreSQL 17. The native local fixture and CI both support concurrent PostgreSQL connections.

## Vercel and Neon

- Import the repository in Vercel and use the repository root as the project root.
- Add Neon PostgreSQL using the Vercel Marketplace. Put app and database in nearby regions.
- Configure `DATABASE_URL`, `BETTER_AUTH_SECRET` (32+ random characters) and `BETTER_AUTH_URL` (the canonical HTTPS deployment URL). Production cookies require HTTPS.
- Provision a separate database/Neon branch for previews. Never supply production credentials to previews or untrusted pull requests.
- Run `npm run db:migrate` against the target database as the controlled migration step before promoting a deployment. The normal build generates Prisma Client and builds Next.js; it does not alter production data.
- Run the teacher bootstrap locally against that database once; remove its password environment variable afterward.
- Verify `/api/health`, create a rehearsal room, join on two devices, finish a short game, export results and test reconnection before class.
- Set provider spending limits and review request/database usage during the rehearsal. No hosting account or paid resource is created by repository setup.

## Backups and recovery

Enable provider backups with a retention period suited to your course. Before migrations and important classes, take a PostgreSQL custom-format backup using `pg_dump --format=custom --file=classroom.backup` with a direct database connection. Keep this encrypted and outside the repository. The teacher's JSON/CSV exports are useful classroom records but do not include login credentials or device sessions and are **not a full database backup**.

Restore with `pg_restore --no-owner --dbname=<separate-test-database> classroom.backup`, then run a preview deployment against that restored database. Confirm teacher login, game history, round summaries and a rejoining team before declaring recovery successful. Never rehearse restoration into the live database. Restore checks and a live classroom rehearsal remain deployment responsibilities.

## Verification record

See [VERIFICATION.md](../VERIFICATION.md) for the executed checks, workload, results and deployment boundaries. The local backup rehearsal can be repeated with `npx tsx scripts/rehearse-backup.ts` against the native fixture on port 55433 after teacher setup. It creates a completed test game, restores a snapshot into a separate temporary database, checks the restored state and cleans up its own test game/database. Its ignored backup file contains test authentication records and must not be published.

## Operational notes

`GET /api/health` returns a boolean database health result. Failed API operations log a random correlation identifier and error class, without credentials. The app uses short HTTP polling, so no persistent WebSocket server is needed: every 2.5 seconds while a round runs, every 3 seconds in the lobby, during a pause and in the debrief (so a start or a resume reaches students within about 3 seconds), and every 15 seconds once the game is finished or archived. A page also checks at once when it becomes visible again or the device comes back online. Polling is built to stay cheap as a game grows:

- A poll carries a cursor (`since`: game, version, last event, summary count). If the version matches, the server answers `{ unchanged: true }` from a small version-only query and never reads the game state. If it differs, the reply holds only the events and round summaries the client lacks, plus their full totals. The client merges them and falls back to a full download if the totals do not add up (`src/lib/sync.ts`).
- Polls take no row lock, so they never queue behind each other or behind commands. Only a poll that finds an expired round takes the lock to settle it.
- Anything a viewer can see must bump `Game.version`: state saves, team joins and team removals do. A new kind of change that skips this would leave clients showing stale data.
- A command reply already contains the full current room, so the browser uses it instead of fetching again.
- The join form asks `{ op: "roster", room }` once the room code looks complete. It answers `{ open, claimed }`: whether new teams can still join, and which countries are taken, so students see taken countries before they submit. It needs no login, only the room code, and is rate limited (60 requests a minute per address) separately from joining.

Archive retains results. Permanent deletion requires typing the room code and removes only the owning teacher's selected game and related records. There is no automatic deletion policy. Rotate team access when sharing a device or recovering a lost team code.

## Learning interface and tutorial sources

The player interface uses country briefings, illustrated decision cards, full resource names, and a two-minute isolated practice. Decision stories rotate by country and round without changing the rules. The page's `lang` attribute follows the language buttons (Japanese only for 日本語; English otherwise), and the font stacks name Japanese fonts that ship with iOS, Android, Windows and macOS. Browser preferences remember the language, briefing acknowledgment, the screen tour, sound, and which notices were seen, for each game and country.

- **Join form.** Under the country list, one line says the country's group, how it scores and its special power.
- **Short briefing.** "Your country in 30 seconds": who you are, how you score (with a progress bar) and your special power, on three cards. The longer explanations fold underneath.
- **Practice.** Six numbered steps on a private copy of the game: the goal, how a round works (`RoundTimeline`), one decision in the real review panel with its result card, an offer card, accepting it in the real diplomacy list, and the round recap. It uses the country chosen on the join form and never sends a command; the classroom timer keeps running.
- **Screen tour.** The first time a team sees a running round, after any centre cards, five short stops point out the clock and actions left, the world event, the decision cards, the Diplomacy tab and the tension meter. Centre cards that arrive during the tour wait until it ends, and so does their sound. The bubble always stays on screen, even when the part it points at is taller than the screen. It can be skipped and replayed from Help.
- **Game updates** (`src/lib/notifications.ts`, `AlertCenter.tsx`). Big moments open a centre card that dims the page and waits for "Got it": the round's world event and what it did to your country, your own action's result (`describeOutcome` in `src/lib/outcome.ts`), being attacked (who won, by how much, and what it cost), independence, general war, and the round closing (points, place, tribute, and after the last round whether peace held) with a link to the recap. At most three wait in turn; your own result and the round's news always stay in the centre. Smaller updates are corner cards with a colour and an icon: offers, replies, a teammate's decision on another device, sabotage, caught spies, an ally leaving, teacher adjustments, tension changing zone, and one-minute and 15-second warnings. Errors also show in the corner so they stay visible on a scrolled phone. With sound on, cards play a tone (and vibrate on phones); after a reload the first tap or key press turns sound back on. A hidden tab shows the number of unread updates in its title.
- **Round recap.** In the debrief each team sees the points it won during play (battles, defence, liberation, adjustments) apart from the round-close award, its new total and place, how each resource moved, and what happened to it (`src/lib/recap.ts`).
- **Header and world event.** The header shows the team's actions as dots (spent, held by an offer, free) while a round is open. The clock turns red in the last minute and pulses in the last 15 seconds. The world event stays visible above the decisions with its effect on your country, and a banner explains a pause.

- [Bilingual video narration](tutorial-narration.md)
- [NotebookLM source and storyboard](notebooklm-source.md)
- [Original illustration prompts and asset paths](art-prompts.md)

Shared rule definitions are in `src/lib/rules.ts`, presentation metadata in `src/lib/presentation.ts`, and the isolated training flow in `src/lib/practice.ts`. Player components live in `src/components/classroom`. No database migration is needed for the learning-interface update. The room response adds a public game identifier and optional structured error details; authentication and command replay remain unchanged.

### Teaching aids

- **Attack odds.** Choosing an attack target shows the attacker's exact chance to win, counted over all 36 pairs of dice, plus both sides' strength before the dice. `warOdds` in `src/lib/rules.ts` and the engine read the same constants (`WAR_COST`, `ALLY_SUPPORT`), and `tests/odds.test.ts` replays the engine over every dice pair so the preview cannot drift from the rules.
- **Round progress.** While a round is open the teacher sees how many teams have used or held both actions (header, Teacher controls, and per team in the roster, which also counts orders held by offers) and who has not acted yet. When every team has finished, Teacher controls offers to close the round early, and a corner card says so.
- **Teacher alerts.** The teacher's screen gets corner cards when every team has finished, at the time warnings, when a round is scored, for each battle and for general war.
- **Projector.** Projection view keeps a small round-control bar at the bottom (start, pause, resume, end round now with a confirmation). Public developments that happen while it is open (a round starting, battles, occupation and liberation, general war, sabotage and caught spies, tension changing zone, round results) appear as large cards that close themselves after about 8 seconds, or on a click. "How to play" opens six slides for the class (mission, resources and goals, a round, diplomacy, war and tension, scoring); their numbers come from `src/lib/rules.ts`.
- **Diplomacy.** Teams see "Waiting for your reply" and "Your offers" first, then "Settled this round", with earlier rounds folded away. The teacher sees all pending proposals.
- **Projection view.** The teacher's projection view (`ProjectionBoard`) shows the round's event, the latest public developments, ranked standings, and the average victory points per country for each political group after every round, with a table version of the chart. It lists public events only: private offers, declines and cancellations are left out even though the teacher's own screen holds them. Group colours are the dark-surface step of the reference categorical palette; the chart uses four groups rather than fourteen countries so every line stays distinguishable.
