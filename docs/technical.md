# Technical notes

The technical reference for Can 1937 Go Right?: settings, deployment, backups, testing, data and security, and how the app works inside. For a plain-language overview and the first-time setup on your own computer, start with the [README](../README.md).

Built with Next.js 16, React 19, Cloud Firestore and Firebase Authentication.

## Settings

The app reads its settings from environment variables. On your own computer they come from the `.env` file (copied from [`.env.example`](../.env.example)). On a host such as Vercel you type them into the host's settings page.

| Setting                               | Local (emulators) | Online (real project) | What it does                                                                                |
| ------------------------------------- | ----------------- | --------------------- | ------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID`     | `demo-classroom`  | your project ID       | Which Firebase project to use. An ID starting with `demo-` means "pretend, emulators only". |
| `NEXT_PUBLIC_FIREBASE_API_KEY`        | `demo-only`       | your web API key      | Identifies the project to the browser. It is not a secret.                                  |
| `NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST` | `127.0.0.1:8187`  | leave out             | Tells the browser to use the local database emulator.                                       |
| `FIRESTORE_EMULATOR_HOST`             | `127.0.0.1:8187`  | leave out             | Tells the server to use the local database emulator.                                        |
| `FIREBASE_AUTH_EMULATOR_HOST`         | `127.0.0.1:9197`  | leave out             | Tells the server to use the local sign-in emulator.                                         |
| `FIREBASE_SERVICE_ACCOUNT_JSON`       | leave out         | the key file's text   | The server's private key for the real project. **Secret.** Or use the next setting instead. |
| `GOOGLE_APPLICATION_CREDENTIALS`      | leave out         | path to the key file  | Alternative to the setting above, for machines where you can keep the key file safe.        |
| `NEXT_PUBLIC_CLASSIC_ROOM`            | optional          | optional              | Set to `1` before building to use the older layout without the interactive map. See below.  |

The server refuses to start with a mix: a `demo-` project needs both emulator hosts, and a real project must have none of them. This stops a test setup from touching real class data by accident.

`npm run test:db` runs Firestore on port 8187 and Authentication on 9197, under the `demo-classroom` project.

`npm run teacher:setup` creates a teacher account from `TEACHER_EMAIL` and `TEACHER_PASSWORD` (at least 12 characters). If the account already exists, it resets the password and signs the teacher out everywhere. Either way it marks the account as a teacher (the `teacher` custom claim). Set the password only while running the command and remove it afterwards. Teachers can change their password in the app with **Change password**.

## Put it online (Firebase and Vercel)

You need a Google account, a GitHub account with this project on it, and about an hour. Do this well before your first class.

### 1. Create the Firebase project

1. Go to the [Firebase console](https://console.firebase.google.com) and create a new project. Use it only for this game, so class data is kept apart from anything else. Google Analytics is not needed.
2. On the project's home page, add a **web app** (the `</>` icon). Any nickname will do; Firebase Hosting is not needed. Firebase then shows a `firebaseConfig` block. Copy the `projectId` and `apiKey` values somewhere; you need them in step 3.
3. Open **Build → Firestore Database → Create database**. Choose the **Standard** edition, keep the database ID as `(default)`, and pick a location close to your students and your website host. For a class in Japan, choose **asia-northeast1 (Tokyo)**. Start in **production mode**. The location cannot be changed later.
4. Open **Build → Authentication → Get started → Sign-in method**, choose **Email/Password**, turn it on and save.
5. Open **Project settings** (the gear icon) **→ Service accounts → Generate new private key**. A `.json` file downloads. This is the server's password to your database: **never commit it, email it or share it.** Keep it outside the project folder.

### 2. Publish the security rules

The rules in [`firestore.rules`](../firestore.rules) stop browsers from reading or changing anything directly; only the app's server can. From the project folder:

```powershell
firebase login
firebase deploy --only firestore:rules --project YOUR_PROJECT_ID
```

`firebase login` opens a browser to sign in to Google (once per computer). Replace `YOUR_PROJECT_ID` with the ID from step 1. This replaces any rules the project already had.

### 3. Put the website on Vercel

1. Sign in to [Vercel](https://vercel.com) with GitHub and import this repository. Vercel detects Next.js by itself.
2. Before deploying, open **Environment Variables** and add:
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`: the `projectId` from step 1.
   - `NEXT_PUBLIC_FIREBASE_API_KEY`: the `apiKey` from step 1.
   - `FIREBASE_SERVICE_ACCOUNT_JSON`: open the downloaded key file in a text editor and paste its **entire** contents.

   Do **not** add any of the three `…EMULATOR_HOST` settings.

3. Deploy. Under the project's **Settings → Functions**, set the region close to your database (for Tokyo, `hnd1`), then redeploy so the change takes effect.

Any other Node.js host works the same way: it must run `npm run build` and `npm start`, with the settings above available both while building and while running. On Google Cloud you can leave out the key and use the service's own identity (Application Default Credentials) instead.

Keep preview deployments and automated tests away from the real project, so tests never write into class data.

### 4. Create the real teacher account

This runs on your computer but talks to the real project. The local `.env` points at the emulators, so move it out of the way first. In PowerShell, from the project folder:

```powershell
Rename-Item .env .env.emulator
$env:NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'YOUR_PROJECT_ID'
$env:GOOGLE_APPLICATION_CREDENTIALS = 'C:\path\to\your-key-file.json'
$env:TEACHER_EMAIL = 'you@your-school.example'
$env:TEACHER_PASSWORD = 'a-long-unique-password'
npm run teacher:setup
Remove-Item Env:TEACHER_PASSWORD, Env:GOOGLE_APPLICATION_CREDENTIALS, Env:NEXT_PUBLIC_FIREBASE_PROJECT_ID
Rename-Item .env.emulator .env
```

Use a real password of at least 12 characters that you do not use anywhere else. You should see **"Teacher ready."** The last line puts your local settings back. (If you never made a local `.env`, skip the first and last lines.) Repeat this for each teacher. Someone who signs up through Firebase in any other way cannot create classes.

### 5. Check it before class

1. Open `https://YOUR-SITE/api/health`. It should show `{"ok":true}`. If it shows `{"ok":false}`, the server cannot reach the database: check the three settings in step 3.
2. Sign in as the teacher, create a room, and join it from two phones.
3. Play one round, download the results, and close and reopen the browser on one phone to check that it reconnects.
4. Afterwards, look at **Usage** in the Firebase console to see how much a game uses, so there are no surprises with a full class.

To update the site later, push to GitHub and Vercel redeploys. Do this **between classes**, never while a game is running.

## Backups and recovery

- **Results.** The teacher's **Download game record** (JSON) and **Download score table** (CSV) are the classroom records. They contain no passwords or device credentials. Download them at the end of every game.
- **The database.** Turn on [Firestore scheduled backups](https://firebase.google.com/docs/firestore/backups) for room data. Practise restoring into a separate database, not over the live one.
- **Teacher accounts.** Each room belongs to a teacher's Firebase account ID (UID), and a database backup does not include accounts. Keep the teacher accounts in the same Firebase project; if one is deleted and re-created, it gets a new ID and loses its rooms.

## Testing

### Quick checks

```powershell
npm test               # game rules (unit tests)
npm run typecheck      # TypeScript
npm run lint           # ESLint
npm run format:check   # Prettier; npm run format fixes what it reports
npm run build          # production build
```

### Browser tests

The browser tests (Playwright) start the site themselves and play real games against the emulators. They refuse to run against anything but the `demo-classroom` emulators.

1. **Terminal 1:** `npm run test:db`, and wait for "All emulators ready!".
2. **Terminal 2**, with the five emulator lines from `.env.example` in your `.env`:

```powershell
npx playwright install chromium   # first time only: downloads a test browser
$env:TEACHER_EMAIL = 'teacher@example.test'
$env:TEACHER_PASSWORD = 'local-emulator-only'
npm run teacher:setup
npm run test:e2e
Remove-Item Env:TEACHER_PASSWORD
```

If `npm run dev` is already running on port 3000, the tests reuse it. The tests create and delete their own rehearsal rooms. They include a 30-device classroom, students racing for the last seat, direct security rule checks and live notifications. The full run takes several minutes.

[GitHub Actions](../.github/workflows/classroom.yml) runs all of the above on every push. [VERIFICATION.md](../VERIFICATION.md) records results over time.

## Rules v4

The authoritative engine and bilingual action reference live in `src/lib/classroom.ts`. Country definitions and world events are in `src/lib/gameEngine.ts`; shared numbers (costs, war results, tension) are in `src/lib/rules.ts`. Costs, development probabilities, two shared orders, accepted treaties, occupation, liberation, tribute, world tension and scoring are covered by engine tests (`tests/rules.test.ts`, `tests/rules-v3.test.ts`, `tests/rules-v4.test.ts`).

- Trade and alliance acceptance has no dice roll.
- Invalid orders cost nothing; valid orders whose roll fails still spend an order.
- An accepted treaty spends one order for each side. A pending offer holds one of the sender's orders until it is answered, and expires at round close.
- Occupied teams can rebuild, resist or trade.
- Every team earns survival VP; independent teams also earn ideology bonuses.
- Resource gains cap at 15; VP is uncapped.
- Results cannot change after the game finishes.
- Historical labels are simplified teaching abstractions.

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
- **Upgrade in place.** The saved state's `rulesVersion` became `classroom-v3`. Games saved under v2 are upgraded with defaults (tension 3, no effects) the next time they are read or changed.
- **Shared events.** New lobbies start with an empty `usedEvents` list. Inside the transaction, each round start samples one unused code uniformly. After the tenth event, all codes become eligible again. Rooms already running without this field keep independent draws. The history stores the code and eligible count in `worldDraw`. Oil has a separate recipient entry. An ongoing penalty records only the changes after the event.
- **Decision review.** `src/lib/decision.ts` supplies capped gains and payment rules to previews and resolution. A rejected `NO_GAIN` command leaves the room unchanged. A new request with `confirmNoGain` can proceed only if the full cost is still available. Only new visible action rolls animate. The history and skip control reuse the stored draws.
- **Practice** runs one decision in an isolated non-final round with a simulated trade partner from another political group. Only a completion flag is saved.

## Classroom management internals

The teacher's private student roster manages names, practice completion, seat limits, transfers, leadership and recovery (see the [teacher guide](classroom-rehearsal.md) for how to use it). Moves and swaps are only allowed in the lobby or during a paused round or recap. A Firestore transaction protects the membership update and both leadership changes. Each seat assignment has a revision that is checked on every command, practice acknowledgement and poll; a new assignment invalidates the previous history cursor. Projection view runs on the teacher's signed-in device, so keep physical control of it.

Automatic rooms run a 15-second recap between rounds. A long disconnection pauses progress. The teacher can schedule a pause at the next recap or pause it directly. Custom rooms wait for the teacher to start each round. Finishing early revises the last summary with the peace bonus, so clients that already saw that recap receive a full update. Rematches use the original round count.

After play starts, the teacher can reopen enrollment for existing teams and raise seat limits. Starting a round or finishing the game closes enrollment. Only the room owner can delete a game. The transaction checks that the game is in the lobby, paused, waiting between rounds without a timer, finished or archived.

## Data and security

Each private `rooms/{roomCode}` document holds the teacher UID, teams, device sessions, clock and a compressed JSON snapshot. Compression preserves nested arrays and reduces the size of the event history. The [Firestore document limit](https://firebase.google.com/docs/firestore/quotas#collections_documents_and_fields) is 1 MiB. This design targets small classes with a bounded number of rounds.

Creating a room atomically reserves its code and creates a random game ID. Transactions update the game, the public version signal and any command receipt together. Requests on the same server queue by document to reduce contention. Firestore transactions also cover requests handled by different servers. Deleting a room removes the receipts and signal in the same transaction.

Device tokens and team codes are stored as hashes. Country ownership comes from an HTTP-only cookie. Teacher sign-in uses Firebase email/password authentication and a seven-day [session cookie](https://firebase.google.com/docs/auth/admin/manage-cookies). The server verifies revocation, the [teacher claim](https://firebase.google.com/docs/auth/admin/custom-claims) and game ownership. State responses contain no credentials. Pending offers, and their declines and cancellations, are visible only to their two parties and the teacher, in both the offer list and the event history (`redactFor` in `src/lib/classroom.ts` decides this for every response). Accepted agreements and game outcomes are public within the room.

Commands carry a request UUID and intended round. Their result is saved, so replaying a request cannot spend resources twice. The browser keeps an interrupted request in session storage and offers a safe retry. When a deadline has passed, the next authorized room request settles the round once, at the recorded deadline. If every browser is offline, settlement waits until one reconnects; expired orders still cannot execute. No cron job or always-running timer is needed.

## Live updates

The browser subscribes to `roomVersions/{gameId}`, which carries only a version number. A change triggers an authenticated request for the viewer's own data. Notifications arriving together are combined. The dashboard also refreshes at deadlines, on reconnect and on return to a visible tab. It checks every 30 seconds while subscribed and falls back to short polling when the listener is unavailable.

- Requests carry a cursor with the game ID, seat assignment, version, last visible event and summary count. The server returns an unchanged response or the missing history. The client verifies totals and requests a full view if necessary.
- A command reply contains the current room. Stale replies cannot overwrite newer views.
- The public roster returns country counts, capacities, joining status and whether this device has a seat. Joining uses a retry key until confirmation. The teacher can issue a five-minute single-use recovery PIN.
- Archiving keeps results. Deletion requires the owning teacher to confirm the room code.

## Learning interface

The UI uses locally bundled Source Serif 4, Source Sans 3, Noto Serif JP and Noto Sans JP. Each device displays English or Japanese; English is the default. Language, sound and notice preferences are stored in the browser.

Shared rules are in `src/lib/rules.ts` and `src/lib/classroom.ts`. Presentation metadata lives in `src/lib/presentation.ts` and the training flow in `src/lib/practice.ts`.

- **Joining.** Illustrated cards show each country's strength, goal and remaining seats. Names are visible to teammates and the teacher.
- **Briefing & power** opens above solo practice in the lobby. Each country has eight historical points covering the full year of 1937, with source links in [briefings.ts](../src/lib/briefings.ts). Separate cards explain the team's resources, scoring and special power. Students can collapse or reopen the briefing without losing practice progress.
- **Practice.** Private development and trade use the live engine. Starting the game closes lobby practice.
- **Screen tour.** Students can open the tour from Help.
- **Results.** The persistent result card uses recorded country changes and the estimate at the time of the action. Medals are derived from confirmed events and accepted agreements in `src/lib/bulletins.ts`. They never modify scoring.
- **Round recap.** In the debrief each team sees the points it won during play (battles, defence, liberation, adjustments) apart from the round-close award, its new total and place, how each resource moved, and what happened to it (`src/lib/recap.ts`).
- **Header and world event.** The header shows the team's actions as dots (spent, held by an offer, free) while a round is open. The clock turns red in the last minute and pulses in the last 15 seconds. The world event stays visible above the decisions with its effect on your country, and a banner explains a pause.

### Teaching aids

- **Attack odds.** Choosing an attack target shows the attacker's exact chance to win, counted over all 36 pairs of dice, plus both sides' strength before the dice. `warOdds` in `src/lib/rules.ts` and the engine read the same constants (`WAR_COST`, `ALLY_SUPPORT`), and `tests/odds.test.ts` replays the engine over every dice pair so the preview cannot drift from the rules.
- **Round progress.** While a round is open the teacher sees how many teams have used or held both actions (header, Teacher controls, and per team in the roster, which also counts orders held by offers) and who has not acted yet. When every team has finished, Teacher controls offers to close the round early, and a corner card says so.
- **Teacher alerts.** The teacher's screen gets corner cards when every team has finished, at the time warnings, when a round is scored, for each battle and for general war.
- **City artwork.** The assets in `public/cities` load locally. Each city uses a painted panorama and a shared transparent building sheet. The site list comes from confirmed country changes and agreements in `src/lib/empire.ts`. These records preserve buildings after a refresh or a team change. Activity follows the current economy. The artwork has no effect on points.
- **Map.** Country positions follow the coastlines of the Natural Earth reference under the painting. Both pins and crests open the same review flow. The map is illustrative and omits political borders. Phones show a smaller map, with the full painting when expanded. The projector requests a public view with a separate event cursor. It receives a student count, accepted agreements and public events. Switching back requests a full teacher view.
- **Classic layout.** To use the earlier decision layout and projector without the interactive map, set `NEXT_PUBLIC_CLASSIC_ROOM=1` before building. Rebuild without the variable to restore the illustrated view. Rooms and games are unaffected.
- **Projector.** Major live developments appear below the timer for five seconds each. The most recent stays visible while the queue is empty. The bulletin combines the event with its consequences. General war has priority. Teacher controls remain available during play and recaps.
- **Diplomacy.** Teams see "Waiting for your reply" and "Your offers" first, then "Settled this round", with earlier rounds folded away. The teacher sees all pending proposals.
- **Projection view.** The teacher's projection view (`ProjectionBoard`) shows the round's event, the latest public developments, ranked standings, and the average victory points per country for each political group after every round, with a table version of the chart. It lists public events only: private offers, declines and cancellations are left out even though the teacher's own screen holds them. Group colours are the dark-surface step of the reference categorical palette; the chart uses four groups rather than fourteen countries so every line stays distinguishable.

### Tutorial material

- [Bilingual video narration](tutorial-narration.md)
- [NotebookLM source and storyboard](notebooklm-source.md)
- [Original illustration prompts and asset paths](art-prompts.md)
