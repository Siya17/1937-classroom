import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

const origin = "http://localhost:3000";
test.use({ actionTimeout: 15000 });

test("world tension shows to everyone and falls when rival groups agree a trade", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await page.request.post("/api/auth/sign-in/email", {
    headers: { Origin: origin },
    data: {
      email: process.env.TEACHER_EMAIL,
      password: process.env.TEACHER_PASSWORD,
    },
  });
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

    // Every viewer sees the same gauge in the header.
    const ukPage = await open(uk);
    const gauge = ukPage.locator(".header-status .tension");
    await expect(gauge).toContainText("World tension");
    await expect(gauge).toContainText("3 / 10");
    await expect(gauge.getByRole("meter")).toHaveAttribute(
      "aria-valuenow",
      "3",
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
    await expect(
      germanyPage.getByText(/Different groups: accepting lowers world tension/),
    ).toBeVisible();
    await germanyPage
      .getByRole("button", { name: /Accept this agreement/ })
      .click();

    // The gauge moves on both devices without a reload, and history says why.
    await expect(germanyPage.locator(".header-status .tension")).toContainText(
      "2 / 10",
      { timeout: 15000 },
    );
    await expect(gauge).toContainText("2 / 10", { timeout: 15000 });
    await tab(ukPage, /^World/);
    await expect(
      ukPage.getByText(/World tension.*: 3 → 2/).first(),
    ).toBeVisible();

    // The teacher's projection board carries the large gauge.
    await page.goto("/dashboard/" + room);
    await page.getByRole("button", { name: /^Projection view/ }).click();
    const board = page.locator(".board");
    await expect(board.locator(".tension-large")).toContainText("2 / 10");
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.screenshot({
      path: "test-results/tension-board.png",
      fullPage: true,
    });
    await ukPage.setViewportSize({ width: 390, height: 844 });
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
