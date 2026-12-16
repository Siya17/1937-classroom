# Make Can 1937 Go Right? easier to play

> **Status: completed (December 2026). Kept as a record; do not follow it as current instructions.** The changes below were made, and the results are recorded in [VERIFICATION.md](../VERIFICATION.md). Two things have changed since it was written:
>
> - **Offers now hold an action.** The plan says sending an offer "reserves nothing". Under Rules v4 an offer holds one of the sender's actions until it is answered. See [What changed in v4](technical.md#what-changed-in-v4).
> - **Code links point to line numbers from December 2026** and may no longer land on the right line.
>
> For how the game works today, read the [README](../README.md) and the [technical notes](technical.md).

Help students join quickly, understand what a choice will cost, and explain what happened at the end of a round. Give the teacher an obvious next step at each stage of the game.

## In scope

- Review the rules, game logic, practice, and help against the student and teacher experience.
- Review the visual hierarchy, accessibility, and English and Japanese copy across desktop, phone, and projection.
- Consider small rule changes when they remove a confusing exception or make decisions clearer. The user approved exploring these changes. Each proposal should earn its place by making the game simpler to learn or run.

## What works

Two shared orders make teammates talk before acting. Treaties require agreement. The practice round lets students learn the same vocabulary without spending live orders. The timer, period illustrations, and navy and gold palette give the game a clear identity. Keep the alert that takes a student straight to an incoming offer and preserves their unfinished decision. [Classroom flow](../README.md#how-a-class-works) · [Browser walkthrough](../e2e/usability.spec.ts)

## Recommended changes

### 1. Make the displayed rules match the engine

- **Private diplomacy.** A pending offer is hidden from the proposal list for other teams, but the world feed still exposes treaty activity. Apply the same visibility rule to both. The parties and teacher see pending, declined, cancelled, and expired offers. Accepted agreements remain visible to the room. [Room API](../src/app/api/classroom/route.ts#L378) · [Treaty events](../src/lib/classroom.ts#L562)
- **Sending and accepting.** A team with zero diplomatic influence can send a free trade offer in the engine, but the screen disables it. Follow the existing engine rule. Sending spends nothing and reserves nothing. Accepting checks both teams, spends one order each, and says which side is short when the deal cannot proceed. Use the same words in the card, inbox, help, and practice. [Treaty rules](../src/lib/classroom.ts#L398) · [On-screen eligibility](../src/lib/presentation.ts#L429)
- **Scoring.** In a verified example, a battle awarded three points immediately and round close awarded three more. The debrief called only the latter “points this round.” Label the close award as “+3 at round close” and show the current total alongside it. Use the same tribute calculation in the preview and at closing. In a second verified example, tribute moved the UK from nine to ten economy at close, so its forecast of two became an award of three. [Scoring engine](../src/lib/classroom.ts#L194) · [Country forecast](../src/components/classroom/CountryDossier.tsx#L75) · [Debrief](../src/app/dashboard/%5BroomCode%5D/DashboardClient.tsx#L436)

### 2. Put the next action first

| Moment                              | First thing to show                                                                                                                                                                                                  |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Student scans the teacher’s QR code | The prefilled join form. Put the mission guide and practice below it.                                                                                                                                                |
| Student opens a live round          | Time, team orders left, current scoring goal and resources, then decisions. Put the full dossier and past results behind a disclosure or in their existing views.                                                    |
| Teacher opens a room                | Lobby controls and joined-team count. Name the primary button “Start first round” and make the minimum clear.                                                                                                        |
| Teacher projects the room           | In the lobby, show the existing QR and room code. During play, show the clock and current event. At debrief, show the score change and a discussion question. Remove tabs and controls that serve no projected task. |

The saved 390px walkthrough fits the width, but the first decision is several screens down behind the header, event, country dossier, and last result. Keep the period art as a smaller supporting element. Use one stable heading per action across the decision card, confirmation, history, and practice. For example, use “Grow your economy” as the heading and “Connect the railway network” as the short scene beneath it. Give each card one scannable cost and result line. Keep the full terms in the existing confirmation. [Join page](../src/app/page.tsx#L100) · [Decision cards](../src/components/classroom/ActionCards.tsx#L79) · [Teacher controls](../src/components/classroom/TeacherControls.tsx#L122) · [Projection](../src/app/dashboard/%5BroomCode%5D/DashboardClient.tsx#L699)

### 3. Tighten the language and finish the round well

- Use the same names for resources, orders, and outcomes in both languages. Fix event copy that says “all countries” when only independent countries are affected. Make Japanese mode announce the right language to assistive technology and translate the common join errors. Keep Escape and focus restoration in practice, and keep background controls out of keyboard navigation while practice is open. [Event rules](../src/lib/classroom.ts#L342) · [Join errors](../src/app/page.tsx#L56) · [Page language](../src/app/layout.tsx#L13) · [Practice](../src/components/classroom/PracticeTutorial.tsx#L31)
- Give historical text and game effects recognizable names. France’s “Maginot Fortification” reads as a defense boost but grants economy and political power. The U.S. starts with “Lend-Lease Boom,” though the act passed in 1941. A label such as “Industrial Capacity” could keep the existing effect. Describe Spain’s civil war as ongoing in the 1937 briefing, or label any deliberate departure from history. [Country data](../src/lib/gameEngine.ts#L81) · [U.S. National Archives](https://www.archives.gov/milestone-documents/lend-lease-act) · [U.S. Holocaust Memorial Museum](https://encyclopedia.ushmm.org/content/en/article/spanish-civil-war)
- End with the existing standings and one question that fits the game’s title. Try “Which choice helped your country but made cooperation harder for the room?” The question gives the teacher a way to discuss collective outcomes while retaining the existing team score. [Current debrief](../src/app/dashboard/%5BroomCode%5D/DashboardClient.tsx#L436)

## Classroom size and scoring

A typical class plays about ten countries in a single room. Use that setup for the main classroom rehearsal. Keep the three-ally bonus in this pass. With nine potential partners, it is reachable and gives diplomacy a reason to extend beyond a single deal. Show when the bonus is out of reach in smaller practice rooms. Review any balance change after watching how teams actually score and negotiate. [Minimum teams](../src/lib/classroom.ts#L335) · [Alliance bonus](../src/lib/rules.ts#L34)

## How to tell whether it improved

- A new team can scan in, tell how many orders it has, and open a decision on a phone without going through the full briefing. Check English and Japanese separately, including keyboard navigation.
- A third team cannot see an unaccepted treaty in the world feed. When a treaty is unaffordable, its participants can tell why without guessing.
- Students can explain the difference between points earned during play, the round-close award, and their total. The preview agrees with the closing calculation for the same game state.
- In a room with roughly ten country teams, the teacher can move from joining through the round to discussion on the same projection screen. Students have time to find partners, read offers, and make decisions, and the standings stay readable for all teams. Check this with a teacher and first-time students.

The current 33 unit tests pass. The visual review used saved desktop and phone browser walkthroughs. Ease of teaching and balance have yet to be observed with students.

## Open questions

No open scope decisions. Classroom pacing and balance remain playtest questions.
