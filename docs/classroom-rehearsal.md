# Running the nine-round classroom game

Use **9 rounds · Automatic** when creating a room. The existing custom setting lets the teacher start each round manually. Older rooms keep their original pace.

## Before students join

Apply the included database migration with `npm run db:migrate` against the intended database before starting the updated app. The migration adds one leader per team and assigns the earliest still-valid device for existing teams. Keep the private teacher dashboard off the projector when displaying team codes or assigning leaders.

## Introduction · 5–7 minutes

1. Show the room QR code in **Projection view**. Use eight countries for 16–24 students or nine for 25. Each team has two or three students.
2. Have one student per country claim it first. That student shares the team code privately. Other students choose **Have a team code? Join your team** on their own device.
3. Explain the two results. The highest total wins nationally, with shared wins for ties. The class succeeds if tension never reaches 10. A national winner is still named after general war.
4. Show a sample decision before starting. Have students find their goal and compare the cost of a domestic action with an offer. The practice game spends no real actions.

## Play · 52 minutes

| Stage                  |                      Time |
| ---------------------- | ------------------------: |
| Opening round          |                 6 minutes |
| Rounds 2–9             | 5 minutes 30 seconds each |
| Eight automatic recaps |           15 seconds each |
| Total decision time    |                50 minutes |

- The teacher starts the first round. Leave a connected dashboard or projector open. The server checks deadlines when devices refresh. If the room goes offline for a long time, the recap waits for the teacher to resume.
- Everyone can review choices. Only the leader can submit. To hand over, match the six-character device label under **Transfer**. A teacher can replace the leader in **Team leaders**. Resetting a team code signs out all of its devices.
- Each country has two actions per round. An unanswered offer reserves an action. Withdrawing or declining releases it. Closing a round expires unanswered offers without charging either side.
- Pause or resume play or the recap from the teacher controls or projector. An early close scores immediately. If a reply is lost, use **Retry pending request** so the original decision is checked before another is sent.
- Round nine ends on the results screen. The peace bonus applies only to independent countries. It is three points at tension 0–4, one at 5–7 and zero at 8–10. Once tension reaches 10, the bonus stays at zero.

## Rehearsal coverage

On 12 December 2026, 137 unit tests and 14 Playwright tests passed. Type checking, lint and the production build also passed. In the two-room load test with 60 polling clients, 95% of requests finished within 2.25 seconds. Earlier development runs saw a timeout and a connection reset. The full rerun passed.

The automated checks use a separate PostgreSQL database. The clock tests simulate all nine deadlines and all eight recaps. The browser suite includes an actual automatic recap and accelerates other rounds through teacher commands. It covers 16 and 25 student sessions, leadership changes, offer privacy, duplicate requests, a lost projector reply and matching final results.

The phone and projection checks use browser viewport sizes. A full 52-minute real-time run, physical iPhone and Android checks, classroom Wi-Fi and back-row projector readability remain unverified.
