import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { signInTeacher } from "./auth";
import { dismissAlerts } from "./alerts";

const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");
test.use({ actionTimeout: 15000 });

test("world tension shows to everyone and falls when rival groups agree a trade", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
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
    title: "Tension rehearsal",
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
  const tab = (p: Page, name: RegExp) =>
    p
      .getByRole("navigation", { name: /Classroom navigation/ })
      .getByRole("button", { name })
      .click();

  try {
    const uk = await team("UK"),
      germany = await team("Germany");
    await team("USA");
    const { state } = await rpc(page.request, { op: "state", room });
    await rpc(page.request, {
      op: "command",
      room,
      requestId: crypto.randomUUID(),
      command: { type: "START", round: state.round },
    });
    // Tension starts at 3, but the round's random world event can move it
    // (the PEACE event lowers it by 1), so read where it actually stands.
    const start: number = (await rpc(page.request, { op: "state", room })).state
        .tension,
      after = start - 1;

    // Every viewer sees the same gauge in the header.
    const ukPage = await open(uk);
    const gauge = ukPage.locator(".header-status .tension");
    await expect(gauge).toContainText("World tension");
    await expect(gauge).toContainText(`${start} / 10`);
    await expect(gauge.getByRole("meter")).toHaveAttribute(
      "aria-valuenow",
      String(start),
    );
    await expect(gauge).toContainText("Calm");

    // A trade between the liberal UK and fascist Germany crosses groups.
    const proposed = await rpc(uk.request, {
      op: "command",
      room,
      requestId: crypto.randomUUID(),
      command: {
        type: "PROPOSE",
        action: "TRADE",
        target: "Germany",
        round: 1,
      },
    });
    expect(proposed.error).toBeUndefined();
    const germanyPage = await open(germany);
    await germanyPage
      .getByRole("navigation", { name: /Classroom navigation/ })
      .getByRole("button", { name: /^Diplomacy/ })
      .click();
    const terms = germanyPage.locator(".dispatch .preview-gains");
    await expect(terms.getByText(/Different groups/)).toBeVisible();
    const change = terms.getByRole("button", { name: /World tension/ });
    await expect(change).toContainText(`${start} → ${after}`);
    await change.click();
    await expect(change.getByText(/World tension/)).toBeVisible();
    await germanyPage
      .getByRole("button", { name: /Accept this agreement/ })
      .click();

    // The gauge moves on both devices without a reload, and history says why.
    await expect(germanyPage.locator(".header-status .tension")).toContainText(
      `${after} / 10`,
      { timeout: 15000 },
    );
    await expect(gauge).toContainText(`${after} / 10`, { timeout: 15000 });
    await tab(ukPage, /^World/);
    await expect(
      ukPage
        .getByText(new RegExp(`World tension.*: ${start} → ${after}`))
        .first(),
    ).toBeVisible();

    // The teacher's projection board carries the large gauge.
    await page.goto("/dashboard/" + room);
    await page.getByRole("button", { name: /^Projection view/ }).click();
    const board = page.locator(".board");
    await expect(board.locator(".tension-large")).toContainText(
      `${after} / 10`,
    );
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.screenshot({
      path: "test-results/tension-board.png",
      fullPage: true,
    });
    await ukPage.setViewportSize({ width: 390, height: 844 });
    await ukPage.evaluate(() => scrollTo(0, 0));
    const world = ukPage.locator(".world-table");
    await expect(world.locator("thead button")).toHaveCount(5);
    for (const width of [320, 390]) {
      await ukPage.setViewportSize({ width, height: 844 });
      const key = world.getByRole("button", { name: /Diplomatic influence/ });
      await key.click();
      await expect(world.locator("caption")).toContainText(
        "Diplomatic influence",
      );
      expect(
        await world.evaluate(
          (el) =>
            el.parentElement!.scrollWidth <= el.parentElement!.clientWidth,
        ),
      ).toBe(true);
      await key.click();
    }
    await ukPage.evaluate(() => scrollTo(0, 0));
    await ukPage.screenshot({
      path: "test-results/tension-mobile.png",
      fullPage: false,
    });
    expect(
      await ukPage.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  } finally {
    await rpc(page.request, { op: "delete", room });
  }
});
