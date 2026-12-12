import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { signInTeacher } from "./auth";
import { dismissAlerts } from "./alerts";
import { warOdds } from "../src/lib/rules";

const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");
// A wrong selector should fail in seconds, not wait out the whole test.
test.use({ actionTimeout: 15000 });

test("odds preview, round progress, split diplomacy and the projection board", async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await signInTeacher(page.request);
  const rpc = async (client: APIRequestContext, body: object) =>
    (
      await client.post("/api/classroom", {
        headers: { Origin: origin },
        data: body,
      })
    ).json();
  const { room } = await rpc(page.request, {
    op: "create",
    title: "Board rehearsal",
    rounds: 2,
    duration: 180,
  });
  const team = async (country: string) => {
    const context = await browser.newContext({ baseURL: origin });
    const joined = await rpc(context.request, {
      op: "join",
      room,
      country,
      name: `${country} team`,
    });
    expect(joined.error).toBeUndefined();
    return context;
  };
  const teacher = async (type: string) => {
    const { state } = await rpc(page.request, { op: "state", room });
    const reply = await rpc(page.request, {
      op: "command",
      room,
      requestId: crypto.randomUUID(),
      command: { type, round: state.round },
    });
    expect(reply.error).toBeUndefined();
  };
  const order = async (
    context: Awaited<ReturnType<typeof team>>,
    command: object,
  ) => {
    const reply = await rpc(context.request, {
      op: "command",
      room,
      requestId: crypto.randomUUID(),
      command: { ...command, round: 1 },
    });
    expect(reply.error).toBeUndefined();
  };
  const open = async (context: Awaited<ReturnType<typeof team>>) => {
    const p = await context.newPage();
    await p.goto("/dashboard/" + room);
    // The first-visit briefing only appears in the lobby, and these rooms are
    // already running when a team opens them.
    await p.getByRole("navigation", { name: /Classroom navigation/ }).waitFor();
    // Close the round's news card and the first-round tour.
    await dismissAlerts(p);
    return p;
  };
  const inbox = (p: Page) =>
    p
      .getByRole("navigation", { name: /Classroom navigation/ })
      .getByRole("button", { name: /^Diplomacy/ })
      .click();

  try {
    const germany = await team("Germany"),
      austria = await team("Austria"),
      uk = await team("UK");
    await teacher("START");

    // 1. The attack review shows the exact odds for the chosen target.
    const germanyPage = await open(germany);
    await germanyPage.locator(".action-menu summary").click();
    await germanyPage
      .getByRole("navigation", { name: /Decision categories/ })
      .getByRole("button", { name: /Security/ })
      .click();
    await germanyPage
      .locator(".decision-card")
      .filter({ hasText: "Launch an attack" })
      .getByRole("button")
      .click();
    const review = germanyPage.locator("#action-review");
    await expect(review.locator(".odds")).toHaveCount(0);
    await review.getByLabel(/Choose another country/).selectOption("Austria");
    const { state } = await rpc(germany.request, { op: "state", room });
    const get = (n: string) =>
      state.countries.find((c: { name: string }) => c.name === n);
    const odds = warOdds(
      { mil: get("Germany").mil, allies: 0 },
      { mil: get("Austria").mil, allies: 0 },
    );
    await expect(review.locator(".odds")).toContainText(
      `${Math.round(odds.chance * 100)}%`,
    );
    await expect(review.locator(".odds")).toContainText(
      `${odds.wins} of the ${odds.total}`,
    );

    // 2. The teacher sees who has finished, on every tab and in the roster.
    await page.goto("/dashboard/" + room);
    const header = page.locator(".actions-remaining");
    await expect(header).toContainText("0 of 3 teams finished");
    await order(germany, { type: "ORDER", action: "SPECIAL" });
    await order(germany, { type: "ORDER", action: "BUILD_ECON" });
    await expect(header).toContainText("1 of 3 teams finished", {
      timeout: 15000,
    });
    await page
      .getByRole("navigation", { name: /Classroom navigation/ })
      .getByRole("button", { name: /Teacher controls/ })
      .click();
    const progress = page.locator(".progress");
    await expect(progress).toContainText("1 of 3 teams finished");
    await expect(progress).toContainText(/No action yet.*(Austria|UK)/);
    await expect(
      page.locator("article.dispatch").filter({ hasText: "Germany" }),
    ).toContainText("Actions used: 2 of 2");

    // 3. Diplomacy separates what waits for me from what I offered.
    await order(uk, { type: "PROPOSE", action: "TRADE", target: "Austria" });
    const austriaPage = await open(austria);
    await inbox(austriaPage);
    await expect(
      austriaPage.getByRole("heading", { name: /Waiting for your reply/ }),
    ).toBeVisible();
    await expect(
      austriaPage.getByText(/You have no offers waiting/),
    ).toBeVisible();
    await expect(
      austriaPage.getByRole("button", { name: /Accept this agreement/ }),
    ).toBeVisible();
    const ukPage = await open(uk);
    await inbox(ukPage);
    await expect(
      ukPage.getByRole("heading", { name: /Your offers/ }),
    ).toBeVisible();
    await expect(
      ukPage.getByText(/Nothing is waiting for your reply/),
    ).toBeVisible();
    await expect(
      ukPage.getByRole("button", { name: /Cancel your proposal/ }),
    ).toBeVisible();
    await austriaPage.getByRole("button", { name: /^Decline/ }).click();
    await expect(
      austriaPage.getByRole("heading", { name: /Settled this round/ }),
    ).toBeVisible();

    // 4. Score two rounds, then project the board.
    await teacher("CLOSE");
    await teacher("START");
    await teacher("CLOSE");
    await page.reload();
    await page.getByRole("button", { name: /^Projection view/ }).click();
    const board = page.locator(".board");
    await expect(board).toBeVisible();
    // At the debrief the score table is the standings; the board adds the chart.
    await expect(page.getByRole("table").locator("tbody tr")).toHaveCount(3);
    await expect(board.locator(".trend svg")).toBeVisible();

    // Headlines never include the private offer events the teacher can see.
    const { state: full } = await rpc(page.request, { op: "state", room });
    const privateSequences = full.events
      .filter((e: { visibleTo?: string[] }) => e.visibleTo)
      .map((e: { sequence: number }) => e.sequence);
    expect(privateSequences.length).toBeGreaterThan(0);
    const shown = await board
      .locator(".headlines li")
      .evaluateAll((items) =>
        items.map((li) => Number((li as HTMLElement).dataset.sequence)),
      );
    expect(shown.length).toBeGreaterThan(0);
    for (const sequence of shown)
      expect(privateSequences).not.toContain(sequence);

    // Hovering the chart reads out every group for that round.
    const plot = board.locator(".trend-plot svg");
    await plot.scrollIntoViewIfNeeded();
    const box = (await plot.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
    await expect(board.locator(".tooltip")).toContainText("After round");
    await page.mouse.move(box.x - 30, box.y + box.height / 2);
    await expect(board.locator(".tooltip")).toHaveCount(0);
    // ...and so does the keyboard.
    await plot.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(board.locator(".tooltip")).toContainText("After round 1");
    await board.locator("summary", { hasText: /table/ }).click();
    await expect(board.locator(".trend tbody tr")).toHaveCount(2);

    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.screenshot({ path: "test-results/board.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: "test-results/board-mobile.png",
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    // Nothing on the board uses a short form that students would not know.
    expect(await board.innerText()).not.toMatch(/\b(Econ|Mil|Pol|Dip|VP)\b/);
  } finally {
    await rpc(page.request, { op: "delete", room });
  }
});
