# 1937 — video source and storyboard

This file, together with the [narration script](tutorial-narration.md), is the source material for a short tutorial video (about 2½ minutes) that introduces the game to students.

## How to use it

**To make a video with NotebookLM:**

1. Open [NotebookLM](https://notebooklm.google.com) and create a new notebook.
2. Add two sources: this file and [`tutorial-narration.md`](tutorial-narration.md). (Upload the files, or paste their text.)
3. Ask NotebookLM for a video or audio overview. In its instructions, ask it to follow the scene plan below and to keep the "Exact mechanics" unchanged.
4. Make one version in English and a separate one in Japanese.
5. Watch the result and check every number against [Exact mechanics to preserve](#exact-mechanics-to-preserve). AI tools sometimes change numbers.

**To record it yourself:** use the scene plan as your shot list and read the narration script. Record the screens from the real app, with the app's language set to match the narration (English or Japanese).

**Tone:** write for university students new to strategy games, in a direct, calm, adult voice. Use full resource names (for example "diplomatic influence", not "DIP") and explain every change that appears on screen.

## Scene plan

| Time      | What is on screen                                                   | What to teach                                                                                                                                                                                                               |
| --------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00–0:20 | Your mission; diplomacy illustration                                | One country per team. Negotiate in person. Aim for victory points.                                                                                                                                                          |
| 0:20–0:45 | United Kingdom short briefing ("Your country in 30 seconds")        | Find your scoring goal and four resources. Ten economy earns two extra victory points per round.                                                                                                                            |
| 0:45–0:55 | Practice step 2: the round timeline                                 | World event → talk → two team actions → round closes and scores → discuss.                                                                                                                                                  |
| 0:55–1:25 | Grow your economy review; result card; industry illustration        | Review cost and possible outcome. Spend one action and two diplomatic influence. Prepared example: economy 8 → 10, diplomatic influence 7 → 5, shown on a result card in the middle of the screen.                          |
| 1:25–1:55 | Offer card in the corner and the diplomacy list; trade illustration | Review before accepting. Each side spends one action and one diplomatic influence, gaining one economy. Sending an offer holds one of the sender's actions until it is answered, but costs nothing unless accepted.         |
| 1:55–2:20 | Action dots in the header and the round recap                       | Two team actions used. Economy 11 and diplomatic influence 4. Earn one participation point plus two economy bonus points: three victory points. The recap separates points won during the round from the round-close award. |
| 2:20–2:35 | Command room; teacher round status                                  | Teacher begins the next round. World events can change resources. Watch for diplomatic offers.                                                                                                                              |

## Exact mechanics to preserve

These match Classroom Rules v4. If the rules change, update this list and the narration script.

- Economy development spends two diplomatic influence and one action. It gains two economy with 70% probability; otherwise one.
- Teams share two actions per round across all their devices.
- Sending a trade or alliance proposal holds one of the sender's actions until the other team answers, and spends no resources. A decline, a cancellation or the round closing frees the action again; accepting turns it into a spent action.
- Acceptance charges both sides, after checking their current resources and remaining actions.
- Trade: one action and one diplomatic influence per country; each gains one economy. One accepted trade per country pair per round.
- Occupied countries can rebuild, work towards independence, and propose or accept trades, but cannot form alliances.
- Practice has six steps, uses prepared results, and never changes the real game.
- Every participating country earns one victory point per round. Independent countries also receive their listed country bonuses.
- The game has no turns: all teams act at the same time during a round, and the teacher controls when rounds start.

## Artwork you can reuse

All illustrations are original images saved in `public/art/`: industry, transport, navy, aviation, army, public, diplomacy and trade (each a `.webp` file). They set the atmosphere; they are not photographs of real historical events. Do not use the navy picture for a country with no coast. The prompts used to make them are in [art-prompts.md](art-prompts.md).

Add screenshots from the real app so the buttons in the video match what students will see. Students who miss the video can still learn from the practice tutorial inside the app.
