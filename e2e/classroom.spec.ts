import { test, expect, type APIRequestContext } from "@playwright/test";
import { signInTeacher } from "./auth";
import { dismissAlerts } from "./alerts";
const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");
async function rpc(client: APIRequestContext, body: Record<string, unknown>) {
  const response = await client.post("/api/classroom", {
    headers: { Origin: origin },
    data: body,
  });
  return response.json();
}
test("complete two-round class, shared orders, replay, authorization and occupation", async ({
  browser,
  request,
}) => {
  const login = await signInTeacher(request);
  expect(login.ok()).toBeTruthy();
  const { room } = await rpc(request, {
    op: "create",
    title: "Integration rehearsal",
    rounds: 2,
    duration: 60,
  });
  const a = await browser.newContext({ baseURL: origin }),
    b = await browser.newContext({ baseURL: origin }),
    teammate = await browser.newContext({ baseURL: origin });
  const joining = await rpc(a.request, {
    op: "join",
    room,
    country: "Germany",
    name: "Team A",
  });
  expect(joining.error).toBeUndefined();
  expect(joining.code).toBeTruthy();
  await rpc(b.request, { op: "join", room, country: "France", name: "Team B" });
  await rpc(teammate.request, {
    op: "recover",
    room,
    country: "Germany",
    code: joining.code,
  });
  const command = (
    client: APIRequestContext,
    type: string,
    extra: Record<string, unknown> = {},
    round = 1,
    id = crypto.randomUUID(),
  ) =>
    rpc(client, {
      op: "command",
      room,
      requestId: id,
      command: { type, round, ...extra },
    });
  expect((await command(a.request, "START", {}, 0)).error).toMatch(/Teacher/);
  await command(request, "START", {}, 0);
  let v = await rpc(a.request, { op: "state", room });
  expect(v.state.countries).toHaveLength(2);
  expect(JSON.stringify(v)).not.toMatch(/codeHash|password|tokenHash|hostPin/);
  await command(a.request, "PROPOSE", { action: "TRADE", target: "France" });
  v = await rpc(a.request, { op: "state", room });
  await command(b.request, "ACCEPT", { proposalId: v.state.proposals[0].id });
  const id = crypto.randomUUID();
  const outcomes = await Promise.all([
    command(a.request, "ORDER", { action: "SPECIAL" }, 1, id),
    command(a.request, "ORDER", { action: "SPECIAL" }, 1, id),
  ]);
  expect(outcomes.every((r) => !r.error)).toBeTruthy();
  v = await rpc(a.request, { op: "state", room });
  expect(
    v.state.countries.find((c: { name: string }) => c.name === "Germany").used,
  ).toBe(2);
  expect(
    (await command(teammate.request, "ORDER", { action: "BUILD_ECON" })).error,
  ).toMatch(/leader/);
  await command(request, "PAUSE");
  expect(
    (await command(b.request, "ORDER", { action: "SPECIAL" })).error,
  ).toMatch(/not accepting/);
  await command(request, "RESUME");
  await Promise.all([command(request, "CLOSE"), command(request, "CLOSE")]);
  await command(request, "START", {}, 1);
  await command(
    request,
    "ADJUST",
    { target: "Germany", resource: "mil", delta: 15, reason: "Rehearsal" },
    2,
  );
  await command(
    request,
    "ADJUST",
    { target: "Germany", resource: "pol", delta: 15, reason: "Rehearsal" },
    2,
  );
  await command(
    request,
    "ADJUST",
    { target: "France", resource: "mil", delta: -15, reason: "Rehearsal" },
    2,
  );
  await command(
    request,
    "ADJUST",
    { target: "France", resource: "econ", delta: -15, reason: "Rehearsal" },
    2,
  );
  await command(a.request, "ORDER", { action: "WAR", target: "France" }, 2);
  v = await rpc(b.request, { op: "state", room });
  expect(
    v.state.countries.find((c: { name: string }) => c.name === "France").master,
  ).toBe("Germany");
  expect(
    (await command(b.request, "ORDER", { action: "REBUILD" }, 2)).error,
  ).toBeUndefined();
  const concurrent = await Promise.all([
    command(a.request, "ORDER", { action: "BUILD_POL" }, 2),
    command(teammate.request, "ORDER", { action: "BUILD_DIP" }, 2),
  ]);
  expect(concurrent.filter((r) => r.error)).toHaveLength(1);
  v = await rpc(a.request, { op: "state", room });
  expect(
    v.state.countries.find((c: { name: string }) => c.name === "Germany").used,
  ).toBe(2);
  const page = await a.newPage();
  await page.goto("/dashboard/" + room);
  await expect(
    page.getByRole("heading", { name: "Integration rehearsal" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/classroom-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/classroom-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await command(request, "CLOSE", {}, 2);
  await command(request, "CLOSE", {}, 2);
  v = await rpc(a.request, { op: "state", room });
  expect(v.state.phase).toBe("FINISHED");
  expect(v.state.summaries).toHaveLength(2);
  expect(
    (await rpc(request, { op: "export", room })).export.state.rulesVersion,
  ).toBe("classroom-v4");
  const other = await rpc(request, { op: "create", title: "Other room" });
  expect(
    (await rpc(a.request, { op: "state", room: other.room })).error,
  ).toBeTruthy();
  await rpc(request, { op: "rotate", room, country: "Germany" });
  expect(
    (await rpc(teammate.request, { op: "state", room })).error,
  ).toBeTruthy();
  await rpc(request, { op: "delete", room });
  await rpc(request, { op: "delete", room: other.room });
  await a.close();
  await b.close();
  await teammate.close();
});

test("ten country teams negotiate and see both outcomes in one room", async ({
  page,
  browser,
}) => {
  test.slow();
  const login = await signInTeacher(page.request);
  expect(login.ok()).toBeTruthy();
  const { room } = await rpc(page.request, {
    op: "create",
    title: "Ten-country rehearsal",
    rounds: 1,
    duration: 300,
  });
  const countries = [
    "UK",
    "France",
    "Germany",
    "USA",
    "USSR",
    "China",
    "Japan",
    "Italy",
    "Poland",
    "Turkey",
  ];
  const teams = await Promise.all(
    countries.map(() =>
      browser.newContext({
        baseURL: origin,
        viewport: { width: 390, height: 844 },
      }),
    ),
  );
  const command = (
    client: APIRequestContext,
    type: string,
    extra: Record<string, unknown> = {},
  ) =>
    rpc(client, {
      op: "command",
      room,
      requestId: crypto.randomUUID(),
      command: { type, round: 1, ...extra },
    });
  try {
    await page.goto("/dashboard/" + room);
    await expect(
      page.getByRole("button", { name: /Start first round/ }),
    ).toBeDisabled();
    for (const [i, team] of teams.entries()) {
      const join = await rpc(team.request, {
        op: "join",
        room,
        country: countries[i],
        name: countries[i] + " team",
      });
      expect(join.error).toBeUndefined();
    }
    await page.reload();
    await expect(
      page.getByRole("button", { name: /Start first round/ }),
    ).toBeEnabled();
    await page.getByRole("button", { name: /^Projection view/ }).click();
    await expect(
      page.getByRole("img", { name: /Classroom joining code/ }),
    ).toBeVisible();
    await expect(page.getByText(/10 country teams joined/)).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: /Classroom navigation/ }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: /Leave projection view/ }).click();
    await page.getByRole("button", { name: /Start first round/ }).click();
    await expect(
      page.getByRole("button", { name: /Pause round/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: /^Projection view/ }).click();
    await expect(page.getByLabel(/Time remaining/)).toBeVisible();
    await expect(
      page.getByRole("img", { name: /Classroom joining code/ }),
    ).toHaveCount(0);

    const [uk, france, observer] = teams.map((team) => team.request);
    const student = await teams[0].newPage();
    await student.goto("/dashboard/" + room);
    const firstDecision = student.locator(".suggestion").first();
    await expect(firstDecision).toBeEnabled();
    expect(
      await firstDecision.evaluate((el) => el.getBoundingClientRect().top),
    ).toBeLessThan(844);
    await dismissAlerts(student);
    await student.screenshot({ path: "test-results/ten-team-phone.png" });
    expect(
      (
        await command(page.request, "ADJUST", {
          target: "UK",
          resource: "dip",
          delta: -15,
          reason: "Test free proposal",
        })
      ).error,
    ).toBeUndefined();
    if (
      !(await student
        .locator(".action-menu")
        .evaluate((e) => e.hasAttribute("open")))
    )
      await student.locator(".action-menu summary").click();
    await student.getByRole("button", { name: /Treaties/ }).click();
    await student
      .locator(".decision-card")
      .filter({ hasText: "Offer a trade agreement" })
      .getByRole("button")
      .click();
    await student.getByLabel(/Choose another country/).selectOption("France");
    const send = student.getByRole("button", { name: /Send this proposal/ });
    await expect(send).toBeEnabled();
    await send.click();
    await expect
      .poll(
        async () =>
          (await rpc(france, { op: "state", room })).state.proposals.length,
      )
      .toBe(1);
    const offer = (await rpc(france, { op: "state", room })).state.proposals[0];
    const current = (await rpc(uk, { op: "state", room })).state;
    expect(
      current.countries.find((c: { name: string }) => c.name === "UK"),
    ).toMatchObject({ dip: 0, used: 0 });
    expect(
      current.events.some(
        (event: { category: string }) => event.category === "TREATY",
      ),
    ).toBe(true);
    const beforeReply = (await rpc(observer, { op: "state", room })).state;
    expect(beforeReply.proposals).toHaveLength(0);
    expect(
      beforeReply.events.some(
        (event: { category: string }) => event.category === "TREATY",
      ),
    ).toBe(false);
    expect(
      (await command(france, "ACCEPT", { proposalId: offer.id })).errorParams
        .country,
    ).toBe("UK");

    expect(
      (
        await command(page.request, "ADJUST", {
          target: "UK",
          resource: "dip",
          delta: 3,
          reason: "Make the test trade affordable",
        })
      ).error,
    ).toBeUndefined();
    expect(
      (await command(france, "ACCEPT", { proposalId: offer.id })).error,
    ).toBeUndefined();
    expect(
      (await command(uk, "PROPOSE", { action: "ALLIANCE", target: "France" }))
        .error,
    ).toBeUndefined();
    const secondOffer = (
      await rpc(france, { op: "state", room })
    ).state.proposals.find(
      (proposal: { kind: string }) => proposal.kind === "ALLIANCE",
    );
    expect(
      (await command(france, "DECLINE", { proposalId: secondOffer.id })).error,
    ).toBeUndefined();
    const afterReply = (await rpc(observer, { op: "state", room })).state;
    expect(
      afterReply.proposals.map((p: { status: string }) => p.status),
    ).toEqual(["ACCEPTED"]);
    expect(
      afterReply.events
        .filter((event: { category: string }) => event.category === "TREATY")
        .map((event: { command: { type: string } }) => event.command.type),
    ).toEqual(["ACCEPT"]);

    const decisions = await Promise.all(
      teams
        .slice(2)
        .map((team) => command(team.request, "ORDER", { action: "SPECIAL" })),
    );
    expect(decisions.every((decision) => !decision.error)).toBe(true);
    const beforeClose = (await rpc(uk, { op: "state", room })).state;
    expect(beforeClose.countries).toHaveLength(10);
    expect(
      beforeClose.countries.every((c: { used: number }) => c.used === 1),
    ).toBe(true);

    await page.getByRole("button", { name: /Leave projection view/ }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: /Close round early/ }).click();
    await expect(
      page.getByRole("heading", { name: /Final results/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: /^Projection view/ }).click();
    await expect(page.getByRole("table").locator("tbody tr")).toHaveCount(10);
    await expect(
      page.getByRole("columnheader", { name: /At round close/ }),
    ).toBeVisible();
    await expect(page.getByText(/national winner/i)).toBeVisible();
    await expect(page.getByText(/Class result/)).toBeVisible();
    await page.screenshot({
      path: "test-results/ten-team-results.png",
      fullPage: true,
    });
  } finally {
    const result = await rpc(page.request, { op: "state", room });
    if (["RUNNING", "PAUSED"].includes(result.state?.phase))
      await command(page.request, "CLOSE", { round: result.state.round });
    await rpc(page.request, { op: "delete", room });
    await Promise.all(teams.map((team) => team.close()));
  }
});
