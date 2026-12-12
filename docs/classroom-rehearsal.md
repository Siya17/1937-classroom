# Running the nine-round classroom game

Use **9 rounds · Automatic** when creating a room. The existing custom setting lets the teacher start each round manually. Older rooms keep their original pace.

## Before students join

Run `npm run db:migrate` against the intended database before launching this version. It preserves existing sessions and adds student seats, names, practice status and assignment tracking. Use **Projection view** on the classroom display. Keep the teacher roster private.

## Introduction · 5–7 minutes

1. Project the room QR. Aim for eight countries with 16–24 students and at least nine with 25. Each country has three seats by default.
2. Everyone scans the same QR, enters a first name or nickname and chooses a country. Students joining friends can jump to a country with players. The first student leads. A full country stays visible. Use **+ Seat** in the roster for an exception.
3. Explain both results. The highest score wins nationally, with joint winners for ties. The class succeeds if tension never reaches 10. General war still allows a national winner.
4. Each student tries one decision on their own device. Ask them to find the cost, the actual change and the estimated points. Check the **Student roster** for completion. You can start at any time with both real actions available.

## Show one turn

1. Tap a country's crest on the map or in the row below it. Pick **Trade** to preview the deal. Only the leader can tap **Offer**.
2. Look at the two diamonds. Gold means free, a lock means held, and a tick means spent. Tap the counter to see the totals. A dotted route is private to the two teams.
3. When the other leader accepts, follow the gold route on the projector. Tap the cream strip to see the exact gains and costs. The map resets each round. Earned buildings stay with the country.
4. Tap a resource icon for its meaning or the city to see the buildings it has earned. Students never spend actions on construction.

## Play · 52 minutes

| Stage                  |                      Time |
| ---------------------- | ------------------------: |
| Opening round          |                 6 minutes |
| Rounds 2–9             | 5 minutes 30 seconds each |
| Eight automatic recaps |           15 seconds each |
| Total decision time    |                50 minutes |

- The teacher starts the first round. Leave a connected dashboard or projector open. The server checks deadlines when devices refresh. If the room goes offline for a long time, the recap waits for the teacher to resume.
- Everyone can review choices. Only the leader submits. Use **Transfer** and pick a teammate by name. Teachers can change leaders from **Student roster**.
- In the lobby or during a pause, select a destination or swap partner next to the student’s name. Confirm the names and destinations. During play, swap the last student in a country to keep it staffed. Scores and offers stay with the countries.
- If someone loses their phone, choose **Replace phone**. Give that student the private five-minute PIN. On the replacement phone, open the room link and choose **Replacing a lost device?**. Restoring the seat signs out the old phone.
- Each country has two actions per round. An unanswered offer reserves an action. Withdrawing or declining releases it. Closing a round expires unanswered offers without charging either side.
- Pause or resume play or the recap from the teacher controls or projector. An early close scores immediately. If a reply is lost, use **Retry pending request** so the original decision is checked before another is sent.
- Round nine ends on the results screen. The peace bonus applies only to independent countries. It is three points at tension 0–4, one at 5–7 and zero at 8–10. Once tension reaches 10, the bonus stays at zero.

## Results

The gold estimate is conditional. The cream result shows recorded changes. Each public headline gets about five seconds. The latest stays visible until another arrives. The end screen separates the national winners from the class outcome.

- **Master Diplomat** rewards completed deals with two different countries.
- **Economic Builder** rewards development that increases the economy in two different rounds.
- **Peacemaker** goes to both partners when an agreement actually lowers tension.

Every country meeting a condition receives the medal once. Medals add no points and leave ties unchanged.

## Rehearsal coverage

On 13 December 2026, 142 unit tests passed along with the 16-test Playwright suite. An additional teacher swap test passed twice with a lost network reply. Type checking, lint and the production build passed. In the two-room test with 60 polling clients, 95% of requests finished within 2.86 seconds on the local rehearsal server.

The automated checks used a separate PostgreSQL database. The clock tests simulated all nine deadlines and all eight recaps. The browser suite included an automatic recap and accelerated other rounds through teacher commands. It covered 16 and 25 student sessions, both practice decisions for all 14 countries in unit tests, competing requests for the last seat, a replacement phone, offer privacy, leader changes, duplicate requests and matching results.

The phone and projection checks use browser viewport sizes. A full 52-minute real-time run, physical iPhone and Android checks, classroom Wi-Fi and back-row projector readability remain unverified.
