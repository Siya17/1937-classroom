# Can 1937 Go Right?

A classroom game in English and Japanese. Each student team leads one country in 1937. Teams talk face to face, make deals through the app and try to earn the most victory points, while keeping the world calm enough to avoid a general war.

Students play on their phones or laptops. The teacher runs the game from their own screen and shows a projection view to the class. This is the web version of the original Python and Google Sheets game, [History-Sim-1937](https://github.com/Siya17/History-Sim-1937).

## Which guide do I need?

| I want to…                                     | Read                                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| Understand the game in five minutes            | [How a class works](#how-a-class-works) and [the rules](#the-rules-in-brief) |
| Run a lesson with the game                     | [Teacher guide](docs/classroom-rehearsal.md)                                 |
| Try the game on my own computer                | [Run it on your own computer](#run-it-on-your-own-computer)                  |
| Put the game online for a real class           | [Put it online](docs/technical.md#put-it-online-firebase-and-vercel)         |
| Check that the code still works after a change | [Check that everything works](#check-that-everything-works)                  |
| Understand how the app is built                | [Technical notes](docs/technical.md)                                         |
| Make a tutorial video                          | [Video narration](docs/tutorial-narration.md)                                |

## How a class works

1. **The teacher creates a room.** Choose **9 rounds · Automatic** (recommended) or **Custom · Teacher starts each round**.
2. **Everyone joins.** Students scan the same QR code, type a nickname and choose a country. The first person in a country becomes its leader. Each country has three seats, and the teacher can add a seat. Teams read **Briefing & power** together, then each student can try one practice decision.
3. **The teacher starts the game.** At least two countries need players. Countries nobody picked stay out, and **Add students** lets late arrivals join an existing team.
4. **Each round** begins with a world event that changes some countries' resources. Teams talk, then use their two actions: develop their country, send or answer offers, attack, spy or use their special power. All of a team's devices share the same two actions.
5. **When time is up**, teams see their points and a 15-second recap before the next round starts. Choose **Pause after this round** to hold the recap for discussion. You can then start the next round or finish the game early with final scores.
6. **At the end**, everyone sees the winning country (or countries, if tied), the class result, the score history and medals. The teacher can download the results, archive the game or start a rematch.

## The rules in brief

- **Resources.** Every country has economy, military strength, political power and diplomatic influence, each up to 15.
- **Actions.** Each team has two per round. If an action is not allowed, nothing is spent. If it is allowed but the dice go badly, the action is still used.
- **Offers.** A trade or alliance offer holds one of the sender's actions until the other team answers. Nothing is paid unless it is accepted; then each side uses an action. No dice are involved.
- **War.** A country can attack once per round. Both sides roll a die and add their military strength and help from allies. If the attacker wins, it earns 3 victory points and takes up to 2 economy; the defender loses 2 economy and 2 military. If the defender holds, it earns 2 points and the attacker loses 2 military.
- **Occupation.** A country whose economy or military falls to 0 is occupied. It pays its occupier 1 economy every round. It can still rebuild, resist or trade, but cannot make alliances. If an occupier is itself occupied, the countries it held go free, and the conqueror earns 2 points for each.
- **Spying.** A successful spy stays secret; the target only sees "sabotage". A caught spy is announced and raises world tension.
- **Special powers.** Each country has one, usable once per game, such as France's Maginot Line or Poland's quick build-up of its army.
- **Scoring.** At the end of each round, every team gets a point for taking part. Independent (not occupied) countries also get bonus points for reaching their own goals, which depend on their political group.
- **World tension** runs from 0 to 10, starts at 3 and is shared by everyone. Wars, caught spies and broken alliances raise it; trade and alliances between different political groups lower it. At 10, general war breaks out: every independent country loses 1 economy each round, and there is no peace bonus. When the game ends, tension of 4 or less gives every independent country +3 points, and 5 to 7 gives +1.

Countries and political labels are simplified for teaching.

## What students and teachers see

- **Illustrated country cards** show each country's goal, starting strength and free seats.
- **Solo practice** lets each student try developing their economy or accepting a pretend trade. It never changes the real game.
- **Advisers** suggest moves throughout the game. Only the team leader can submit. A screen tour is available from **Help**.
- **Pop-up cards.** Big cards in the middle of the screen for important moments (the world event, your own result, being attacked, the round's score). Small cards in the corner for offers and other updates. Sound is optional.
- **Attack odds.** Before attacking, students see their exact chance of winning.
- **Round recap** in each break: points, place and what changed.
- **Medals** at the end, for every country that earned them. Medals do not change points or break ties.

The teacher sees which teams have used their actions and can end the round early once everyone is done. The **Projection view**, for the classroom screen, shows the clock, the world event, the latest news, the standings and a chart, plus six "How to play" slides. It hides student names, private offers and teacher notes.

## Run it on your own computer

This lets you try the whole game on one computer, with a pretend database that lives only on your machine. Nothing goes online. Allow about 30 minutes the first time.

The commands below are for **PowerShell** on Windows. In VS Code, open it with **Terminal → New Terminal**. Type or paste each line and press Enter.

### Step 1. Install the tools (once)

You need three programs. Check whether you already have each one by running its check command. If you see a version number that is new enough, skip to the next one.

| Program          | Why it is needed                     | Check command        | Need         | Where to get it                                                                                                       |
| ---------------- | ------------------------------------ | -------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------- |
| **Node.js**      | Runs the website                     | `node --version`     | 22.12 or new | [nodejs.org](https://nodejs.org) — choose the LTS installer, keep the default options                                 |
| **Java**         | Runs the pretend (emulated) database | `java -version`      | 21 or newer  | [adoptium.net](https://adoptium.net) — Temurin 21 LTS; tick "Set JAVA_HOME" and "Add to PATH" if the installer offers |
| **Firebase CLI** | Starts the pretend database          | `firebase --version` | any recent   | After Node.js is installed, run `npm install -g firebase-tools`                                                       |

After installing anything, **close the terminal and open a new one** so it can find the new program.

### Step 2. Download the project's building blocks (once)

Open a terminal in the project folder (the folder that contains this README). Then run:

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

- `npm ci` downloads the libraries the game uses into a `node_modules` folder. It takes a few minutes.
- The second line creates a settings file called `.env` by copying `.env.example`. These settings point the app at the pretend database. If you already had a `.env`, make sure it contains the five lines from `.env.example`.

### Step 3. Start the pretend database (Terminal 1)

```powershell
npm run test:db
```

The first run downloads the emulators. Wait until you see **"All emulators ready!"**. **Leave this terminal open** for as long as you are playing. Closing it (or pressing Ctrl+C) stops the database and **erases everything in it**.

### Step 4. Create a teacher account and start the site (Terminal 2)

Open a **second** terminal (the **+** button in VS Code's terminal panel), in the same project folder. Run these lines:

```powershell
$env:TEACHER_EMAIL = 'teacher@example.test'
$env:TEACHER_PASSWORD = 'local-emulator-only'
npm run teacher:setup
Remove-Item Env:TEACHER_PASSWORD
npm run dev
```

- The first two lines set a teacher email and password for this terminal only. The password must be at least 12 characters. These are pretend values that only work on your computer.
- `npm run teacher:setup` creates the teacher. You should see **"Teacher ready."**
- `Remove-Item` forgets the password again, so it is not left lying around.
- `npm run dev` starts the website. Wait until it shows **"Ready"** and an address. Leave this terminal open too.

### Step 5. Play

1. Open http://localhost:3000 in your browser.
2. Choose **Teacher sign in** and sign in with `teacher@example.test` and `local-emulator-only`.
3. Create a classroom. You will see a room code and QR code.
4. To pretend to be students, open the same address in **a private (incognito) window** and in **a different browser** (for example Edge and Chrome). Join with the room code, using a different country in each. Each browser counts as a separate student.

Phones cannot join this local version: the pretend database only accepts connections from your own computer. To play with real phones, [put the game online](docs/technical.md#put-it-online-firebase-and-vercel).

### Next time

You only repeat steps 3 to 5. Because the pretend database is wiped whenever it stops, you need to run the teacher setup lines in step 4 again every time.

### If something goes wrong

| What you see                                                                  | What to do                                                                                                                                                         |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `'node'` / `'java'` / `'firebase'` **is not recognized**                      | The program is not installed, or the terminal was opened before you installed it. Install it, then close and reopen the terminal.                                  |
| **running scripts is disabled on this system**                                | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, answer `Y`, then try again. This lets PowerShell run the npm and firebase commands.                     |
| `npm run test:db` says a **port is taken** (8187 or 9197)                     | Another copy is already running. Close the other terminal that runs it, or restart the computer.                                                                   |
| `teacher:setup` says **Set TEACHER_EMAIL and TEACHER_PASSWORD**               | The two `$env:` lines were run in a different terminal, or the password is shorter than 12 characters. Run all the step 4 lines in the same terminal.              |
| `teacher:setup` or the site fails with **ECONNREFUSED** or a connection error | The pretend database is not running. Start step 3 again in Terminal 1 and wait for "All emulators ready!".                                                         |
| **Use both Firebase emulators with a demo project only**                      | Your `.env` is missing some of the five lines from `.env.example`, or mixes them with real Firebase settings. Copy all five lines from `.env.example` into `.env`. |
| Sign-in fails after the database was restarted                                | The database was wiped. Run the step 4 teacher setup lines again.                                                                                                  |
| The site opens on port 3001 instead of 3000                                   | Something else is using port 3000. Use the address the terminal shows.                                                                                             |

## Put it online

For a real class you need a free Firebase project (for the database and sign-in) and a website host such as Vercel. The [step-by-step deployment guide](docs/technical.md#put-it-online-firebase-and-vercel) walks through it. Always try a short game on two devices before class, and only update the site between classes, never while a game is running.

## Backups

The teacher's downloads (**Download game record** and **Download score table**) are the class's results. For copies of the whole database and how to recover teacher accounts, see [backups and recovery](docs/technical.md#backups-and-recovery).

## Check that everything works

Run these after changing any code. Each one prints a clear pass or fail.

```powershell
npm test               # the game rules
npm run typecheck      # the code fits together
npm run lint           # common code mistakes
npm run format:check   # formatting (npm run format fixes it for you)
npm run build          # the site builds
```

The browser tests, which play real games in a browser, need a little more setup; see [browser tests](docs/technical.md#browser-tests).

GitHub runs all of these automatically on every push. [VERIFICATION.md](VERIFICATION.md) records what was checked and when.

## More detail

- [Teacher guide](docs/classroom-rehearsal.md): running a lesson, timings and fixing common problems.
- [Technical notes](docs/technical.md): settings, deployment, backups, testing, data and security, rule changes and how the app works inside.
- Teaching material: [video narration](docs/tutorial-narration.md), [NotebookLM source and storyboard](docs/notebooklm-source.md) and [illustration prompts](docs/art-prompts.md).
- [Game review plan](docs/game-review-plan.md): the December 2026 usability review (completed).
