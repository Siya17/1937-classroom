# Technical notes

The full technical reference for Can 1937 Go Right?: setup, rules details, data and security, deployment, backups and how the app works inside. The [README](../README.md) gives the plain-language overview.

Built with Next.js 16, React 19, Cloud Firestore and Firebase Authentication.

## Local setup

Follow the [PowerShell quick start](../README.md#running-it-on-your-own-computer). The Firebase CLI runs Firestore on port 8187 and Authentication on 9197. Use the same demo project ID in the CLI, web client and Admin SDK. Keep the emulator settings together. The server rejects mixed demo and real environments. The browser connects to the Firestore emulator on the local computer.

`npm run teacher:setup` creates a teacher or resets an existing account's password, revokes its sessions and adds the `teacher` custom claim. Supply the email and password only while running setup. Teachers can change passwords from the app.

## Classroom flow

1. The teacher creates a nine-round automatic room or a custom teacher-paced room.
2. Students scan the shared room QR and choose a country with space. The first student leads and the teacher can override leadership and capacity.
3. Start with at least two staffed countries. The server excludes empty teams. Existing devices can reconnect.
4. Each country shares two orders per round. Students negotiate face to face and propose treaties through the app. Sending an offer holds one of the sender's orders until it is answered; resources are paid only when it is accepted.
5. Expiry scores the round. Automatic rooms run a 15-second recap before the next round. A long disconnection pauses progression. Custom rooms wait for a teacher command.
6. After the final round, review joint rankings, export CSV/JSON, archive, or create a fresh rematch.

Use the private student roster to manage names, practice completion, seat limits, transfers, leadership and recovery. Moves and swaps require the lobby or a paused round or recap. A Firestore transaction protects the membership update and both leadership changes. Assignments have a revision checked on each command, practice acknowledgement and poll. A new assignment invalidates the previous history cursor. Projection view runs on the teacher's authenticated device, so keep physical control of it.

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
- **Shared events.** New lobbies start with an empty `usedEvents` list. Inside the transaction, each round start samples one unused code uniformly. After the tenth event, all codes become eligible again. Rooms already running without this field keep independent draws. The history stores the code and eligible count in `worldDraw`. Oil has a separate recipient entry. An ongoing penalty records only the changes after the event.
- **Decision review.** `src/lib/decision.ts` supplies capped gains and payment rules to previews and resolution. A rejected `NO_GAIN` command leaves the room unchanged. A new request with `confirmNoGain` can proceed only if the full cost is still available. Only new visible action rolls animate. The history and skip control reuse the stored draws.
- **Practice** runs one decision in an isolated non-final round with a simulated trade partner from another political group. Only a completion flag is saved.

## Persistence and trust boundary

Each private `rooms/{roomCode}` document holds the teacher UID, teams, device sessions, clock and a compressed JSON snapshot. Compression preserves nested arrays and reduces the size of the event history. The [Firestore document limit](https://firebase.google.com/docs/firestore/quotas#collections_documents_and_fields) is 1 MiB. This design targets small classes with a bounded number of rounds.

Creating a room atomically reserves its code and creates a random game ID. Transactions update the game, the public version signal and any command receipt together. Requests on the same server queue by document to reduce contention. Firestore transactions also cover requests handled by different servers. Deleting a room removes the receipts and signal in the same transaction.

Device tokens and team codes are stored as hashes. Country ownership comes from an HTTP-only cookie. Teacher sign-in uses Firebase email/password authentication and a seven-day [session cookie](https://firebase.google.com/docs/auth/admin/manage-cookies). The server verifies revocation, the [teacher claim](https://firebase.google.com/docs/auth/admin/custom-claims) and game ownership. State responses contain no credentials. Pending offers, and their declines and cancellations, are visible only to their two parties and the teacher, in both the offer list and the event history (`redactFor` in `src/lib/classroom.ts` decides this for every response). Accepted agreements and game outcomes are public within the room.

Commands carry a request UUID and intended round. Their result is persisted, so replay cannot spend resources twice. The browser retains an interrupted request in session storage and offers a safe retry. On an expired deadline, the next authorized room request settles the round once at the recorded deadline. With every browser offline, settlement is deferred until reconnection; expired orders still cannot execute. No cron or always-running timer is needed.

## Verification

```powershell
npm test
npm run typecheck
npm run lint
npm run format:check   # npm run format fixes what it reports
npm run build
# Start npm run test:db in another terminal. Use .env.example's settings.
$env:TEACHER_EMAIL = 'teacher@example.test'
$env:TEACHER_PASSWORD = 'local-emulator-only'
npm run teacher:setup
npx playwright install chromium
npm run test:e2e
Remove-Item Env:TEACHER_PASSWORD
```

Playwright uses the demo emulators and creates and deletes rehearsal rooms. The test suite includes a 30-device classroom, simultaneous seat claims, direct security rule checks and live notifications. Historical performance results in [VERIFICATION.md](../VERIFICATION.md) describe the previous database.

## Firebase deployment

1. In a dedicated Firebase project, register a web app, create a Standard Firestore database in Native mode using the default database ID and enable Authentication's email/password provider. Choose a location near the Next.js server. For a class in Japan, Tokyo is a natural choice.
2. Review [Firestore rules](../firestore.rules) and publish them to the dedicated project with `firebase deploy --only firestore:rules --project YOUR_PROJECT_ID`. This replaces that project's Firestore rules. The only permitted client operation is reading an individual version document. Private data and writes require the server.
3. Deploy the Next.js app on a Node.js host such as Vercel. Supply the web app's `NEXT_PUBLIC_FIREBASE_PROJECT_ID` and `NEXT_PUBLIC_FIREBASE_API_KEY` at build and runtime. Omit all three emulator settings. The public key identifies the project. Keep the service account private.
4. Use [Firebase Admin credentials](https://firebase.google.com/docs/admin/setup) with Firestore and Firebase Authentication access. On Google infrastructure use Application Default Credentials. Elsewhere use a server-only `FIREBASE_SERVICE_ACCOUNT_JSON` secret containing the service account JSON, or `GOOGLE_APPLICATION_CREDENTIALS` pointing to a protected file. Keep previews and automated tests isolated from classroom data.
5. In a trusted shell, use the same real project settings and server credentials for `npm run teacher:setup`. Remove the local demo settings from the environment and dotenv file for this command. Set `TEACHER_EMAIL` and a unique `TEACHER_PASSWORD` of at least 12 characters, then clear the password after setup. An ordinary Firebase user cannot create classes.
6. Check `/api/health` over HTTPS. Sign in, join a rehearsal room on two devices, play through a round, export results and test reconnection. Check usage in the Firebase console after rehearsal.

## Backups and recovery

Use [Firestore scheduled backups](https://firebase.google.com/docs/firestore/backups) for room data. Test recovery into an isolated database. Preserve the corresponding Firebase Authentication accounts and UIDs separately because they identify the teachers who own each room. The CSV and JSON downloads are classroom records. They omit device credentials and sign-in data.

## Operational notes

The browser subscribes to `roomVersions/{gameId}`, which carries only a version number. A change triggers an authenticated request for the viewer's own data. Notifications arriving together are combined. The dashboard also refreshes at deadlines, on reconnect and on return to a visible tab. It checks every 30 seconds while subscribed and falls back to short polling when the listener is unavailable.

- Requests carry a cursor with the game ID, seat assignment, version, last visible event and summary count. The server returns an unchanged response or the missing history. The client verifies totals and requests a full view if necessary.
- A command reply contains the current room. Stale replies cannot overwrite newer views.
- The public roster returns country counts, capacities, joining status and whether this device has a seat. Joining uses a retry key until confirmation. The teacher can issue a five-minute single-use recovery PIN.
- Archiving retains results. Deletion requires the owning teacher to confirm the room code.

## Learning interface and tutorial sources

The UI uses locally bundled Source Serif 4, Source Sans 3, Noto Serif JP and Noto Sans JP. Each device displays English or Japanese. English is the default, including for devices that previously displayed both languages. Language, sound and notice preferences are stored in the browser.

- **Joining.** Illustrated cards show each country's strength, goal and remaining seats. Names are visible to teammates and the teacher.
- **Short briefing.** "Your country in 30 seconds": who you are, how you score (with a progress bar) and your special power, on three cards. The longer explanations fold underneath.
- **Practice.** Private development and trade use the live engine. Starting the game closes lobby practice.
- **Screen tour.** Students can open the tour from Help.
- **Results.** The persistent result card uses recorded country changes and the estimate at the time of the action. Medals are derived from confirmed events and accepted agreements in `src/lib/bulletins.ts`. They never modify scoring.
- **Round recap.** In the debrief each team sees the points it won during play (battles, defence, liberation, adjustments) apart from the round-close award, its new total and place, how each resource moved, and what happened to it (`src/lib/recap.ts`).
- **Header and world event.** The header shows the team's actions as dots (spent, held by an offer, free) while a round is open. The clock turns red in the last minute and pulses in the last 15 seconds. The world event stays visible above the decisions with its effect on your country, and a banner explains a pause.

- [Bilingual video narration](tutorial-narration.md)
- [NotebookLM source and storyboard](notebooklm-source.md)
- [Original illustration prompts and asset paths](art-prompts.md)

Shared rules are in `src/lib/rules.ts` and `src/lib/classroom.ts`. Presentation metadata lives in `src/lib/presentation.ts` and the training flow in `src/lib/practice.ts`. Apply the student seat migration before using this version.

### Teaching aids

- **Attack odds.** Choosing an attack target shows the attacker's exact chance to win, counted over all 36 pairs of dice, plus both sides' strength before the dice. `warOdds` in `src/lib/rules.ts` and the engine read the same constants (`WAR_COST`, `ALLY_SUPPORT`), and `tests/odds.test.ts` replays the engine over every dice pair so the preview cannot drift from the rules.
- **Round progress.** While a round is open the teacher sees how many teams have used or held both actions (header, Teacher controls, and per team in the roster, which also counts orders held by offers) and who has not acted yet. When every team has finished, Teacher controls offers to close the round early, and a corner card says so.
- **Teacher alerts.** The teacher's screen gets corner cards when every team has finished, at the time warnings, when a round is scored, for each battle and for general war.
- **City artwork.** The assets in `public/cities` load locally. Each city uses a painted panorama and a shared transparent building sheet. The site list comes from confirmed country changes and agreements in `src/lib/empire.ts`. These records preserve buildings after a refresh or a team change. Activity follows the current economy. The artwork has no effect on points.
- **Map.** Country positions follow the coastlines of the Natural Earth reference under the painting. Both pins and crests open the same review flow. The map is illustrative and omits political borders. Use the smaller map on phones and the full painting when expanded. The projector requests a public view with a separate event cursor. It receives a student count, accepted agreements and public events. Switching back requests a full teacher view.
- **Display fallback.** To use the earlier decision layout and projector without the interactive map, set `NEXT_PUBLIC_CLASSIC_ROOM=1` before building. Rebuild without the variable to restore the illustrated view. This switch preserves the room and game state.
- **Projector.** Major live developments appear below the timer for five seconds each. The most recent stays visible while the queue is empty. The bulletin combines the event with its consequences. General war has priority. Teacher controls remain available during play and recaps.
- **Diplomacy.** Teams see "Waiting for your reply" and "Your offers" first, then "Settled this round", with earlier rounds folded away. The teacher sees all pending proposals.
- **Projection view.** The teacher's projection view (`ProjectionBoard`) shows the round's event, the latest public developments, ranked standings, and the average victory points per country for each political group after every round, with a table version of the chart. It lists public events only: private offers, declines and cancellations are left out even though the teacher's own screen holds them. Group colours are the dark-surface step of the reference categorical palette; the chart uses four groups rather than fourteen countries so every line stays distinguishable.
