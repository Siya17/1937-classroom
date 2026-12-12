# Can 1937 Go Right?

A classroom game in English and Japanese. Each student team leads one country in 1937. Teams talk face to face, make deals through the app and try to earn the most victory points, while keeping the world calm enough to avoid a general war.

Students play on their phones or laptops. The teacher runs the game from their own screen and shows a projection view to the class. This is the web version of the original Python and Google Sheets game, [History-Sim-1937](https://github.com/Siya17/History-Sim-1937).

## How a class works

1. **The teacher creates a room.** Choose the nine-round automatic preset or set a custom pace. The [classroom guide](docs/classroom-rehearsal.md) includes timing and teacher controls.
2. **Everyone joins.** Scan the same QR, enter a nickname and choose a country. The first person leads. Three students can join each country unless the teacher adds a seat. Everyone tries one individual practice decision.
3. **The teacher starts the game.** At least two countries are needed. Countries nobody picked stay out of the game, and no new teams can join after the start.
4. **Each round** begins with a world event that changes some countries' resources. Teams talk, then use their two actions: develop their country, send or answer offers, attack, spy or use their special power. All of a team's devices share the same two actions.
5. **When time is up**, teams see their points and a 15-second bulletin before the next automatic round. The teacher can pause play or a recap, end a round early or start the next round.
6. **At the end**, everyone sees the national winner or winners, the class result, score history and medals. The teacher can download the results (CSV or JSON), archive the game or start a rematch.

The teacher can move or swap students before play and during pauses, reassign leadership or recover a lost phone. Use **Projection view** to keep names, private offers and teacher notes off the classroom display.

## The rules in brief

- **Resources.** Every country has economy, military strength, political power and diplomatic influence, each up to 15.
- **Actions.** Each team has two per round. If an action is not allowed, nothing is spent. If it is allowed but fails on the dice, the action is still used.
- **Offers.** A trade or alliance offer holds one of the sender's actions until the other team answers. Nothing is paid unless it is accepted; then each side uses an action. No dice are involved.
- **War.** A country can attack once per round. Both sides roll a die and add their military strength and help from allies. If the attacker wins, it earns 3 victory points and can take up to 2 economy; the defender loses 2 economy and 2 military. If the defender holds, it earns 2 points and the attacker loses 2 military.
- **Occupation.** A country whose economy or military falls to 0 is occupied. It pays its occupier 1 economy every round. It can still rebuild, resist or trade, but cannot make alliances. If an occupier is occupied in turn, the countries it held go free, and the conqueror earns 2 points for each.
- **Spying.** A successful spy stays secret; the target only sees "sabotage". A caught spy is announced and raises world tension.
- **Special powers.** Each country has one, usable once per game, such as France's Maginot Line or Poland's quick build-up of its army.
- **Scoring.** When each round closes, every team gets points for taking part, and independent countries also get bonus points for reaching their own goals, which depend on their political group.
- **World tension** runs from 0 to 10, starts at 3 and is shared by everyone. Wars, caught spies and broken alliances raise it; trade and alliances between different political groups lower it. At 10, general war breaks out: every independent country loses 1 economy each round, and there is no peace bonus. When the game ends, tension of 4 or less gives every independent country +3 points, and 5 to 7 gives +1.

Countries and political labels are simplified for teaching.

## What students see
- **Illustrated country cards** show a goal, starting strength and available seats.
- **Solo practice** lets each student develop their economy or accept a simulated trade.
- **Advisers** suggest moves throughout the game. Only the leader submits. The optional screen tour is available through Help.
- **Team results** show actual changes and conditional points. At the end, every qualifying country receives each medal it earned. Medals have no effect on points or ties.
- **Pop-up cards.** Big ones in the middle of the screen for important moments (the world event, your own result, being attacked, the round's score). Small ones in the corner for offers and other updates. Sound is optional.
- **Attack odds.** Before attacking, the exact chance of winning.
- A **round recap** in each discussion break: points, place and what changed.

The teacher sees which teams have used their actions and can end the round early once everyone is done. The projection view shows the clock, the world event, the latest news, the standings and a chart, and has six "How to play" slides for the class.

## Running it on your own computer

You need Node.js 22.12 or newer, and Docker for the database. In PowerShell, in this folder:

```powershell
Copy-Item .env.example .env   # then edit .env (see below)
npm ci                        # install what the app needs
docker compose up -d          # start the database
npm run db:migrate            # create the database tables
$env:TEACHER_EMAIL = 'teacher@example.com'
$env:TEACHER_PASSWORD = 'a-unique-password-at-least-12-characters'
npm run teacher:setup         # create the teacher account
Remove-Item Env:TEACHER_PASSWORD
npm run dev                   # start the site
```

In `.env`, set the database address, a long random secret, and the site's address. Then open http://localhost:3000.

There is no public sign-up: `teacher:setup` creates the teacher account, or resets its password if it exists. Never save that password in a file.

## Putting it online

This has not been done yet. The plan is Vercel for the site and Neon for the database; the steps and safety rules are in the [technical notes](docs/technical.md#vercel-and-neon). Before the first real class, rehearse: create a room, join from two devices, play a short game, download the results and test reconnecting.

**Update the site between classes, never while a round is running.**

## Backups

Turn on the database provider's automatic backups. Before big changes or important classes, also make a manual backup; see the [technical notes](docs/technical.md#backups-and-recovery). The results you download from the teacher's screen are a record of the class, not a full backup.

## Checking that everything works

```powershell
npm test               # the game rules
npm run typecheck      # the code fits together
npm run lint           # common code mistakes
npm run format:check   # formatting (npm run format fixes it)
npm run build          # builds the site
npm run test:e2e       # plays real games in a browser; needs a test database
```

GitHub is set up to run these on every push. [VERIFICATION.md](VERIFICATION.md) records what was checked and when.

## More detail

- [Technical notes](docs/technical.md): how the app is built, data and security, the rule changes in v3 and v4, deployment, backups and testing without Docker.
- Teaching material: [video narration](docs/tutorial-narration.md), [NotebookLM source](docs/notebooklm-source.md) and [illustration prompts](docs/art-prompts.md).
