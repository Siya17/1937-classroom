import { test, expect, type APIRequestContext } from "@playwright/test";
import { signInTeacher } from "./auth";
const baseURL =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");

test("lost projection reply, safe retry, bilingual phone layout and a leader handover", async ({
  browser,
  page,
}) => {
  test.setTimeout(90000);
  await signInTeacher(page.request);
  const rpc = async (client: APIRequestContext, data: object) =>
    (
      await client.post("/api/classroom", {
        headers: { Origin: baseURL },
        data,
      })
    ).json();
  const { room } = await rpc(page.request, { op: "create", automatic: true });
  const devices = await Promise.all(
    Array.from({ length: 3 }, () =>
      browser.newContext({
        baseURL,
        viewport: { width: 320, height: 750 },
        reducedMotion: "reduce",
      }),
    ),
  );
  const [first, second, other] = devices;
  try {
    const join = await rpc(first.request, {
      op: "join",
      room,
      country: "France",
    });
    await rpc(other.request, { op: "join", room, country: "UK" });
    await rpc(second.request, {
      op: "recover",
      room,
      country: "France",
      code: join.code,
    });
    const secondView = await rpc(second.request, { op: "state", room });
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/dashboard/" + room);
    await page.getByRole("button", { name: /^Projection view/ }).click();
    const ids: string[] = [];
    await page.route("**/api/classroom", async (route) => {
      const data = route.request().postDataJSON();
      if (data.command?.type !== "START") return route.continue();
      ids.push(data.requestId);
      if (ids.length > 1) return route.continue();
      const answer = await route.fetch();
      expect(answer.ok()).toBe(true);
      await route.abort("failed");
    });
    await page.getByRole("button", { name: /Start first round/ }).click();
    await page.getByRole("button", { name: /Retry pending request/ }).click();
    await expect.poll(() => ids.length).toBe(2);
    expect(ids[0]).toBe(ids[1]);
    await expect(
      page.getByRole("button", { name: /Retry pending request/ }),
    ).toHaveCount(0);
    await expect(page.getByLabel(/Time remaining/)).toBeInViewport();
    expect(await page.locator("body").innerText()).not.toContain(
      secondView.deviceId.slice(0, 6).toUpperCase(),
    );
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect(page.getByLabel(/Time remaining/)).toBeInViewport();
    const phone = await first.newPage();
    await phone.goto("/dashboard/" + room);
    await expect(phone.locator(".suggestion").first()).toBeVisible();
    for (const language of ["日本語", "English"]) {
      const settings = phone.locator(".room-settings");
      if (!(await settings.evaluate((e) => e.hasAttribute("open"))))
        await settings.locator("summary").first().click();
      await expect(settings.locator("nav button")).toHaveText([
        "English",
        "日本語",
      ]);
      await settings
        .getByRole("button", { name: language, exact: true })
        .click();
      await phone.evaluate(async () => {
        await document.fonts.ready;
      });
      expect(
        await phone.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
    }
    await phone.locator(".suggestion").first().click();
    await expect(phone.locator("#action-review button.primary")).toBeEnabled();
    await phone.locator(".role-panel summary").click();
    phone.once("dialog", (d) => d.accept());
    await phone.locator(".role-panel button").first().click();
    await expect(phone.locator(".role-panel summary")).toContainText(
      "Teammate",
    );
    await expect(phone.locator("#action-review")).toHaveCount(0);
    await phone.locator(".suggestion").first().click();
    await expect(phone.locator("#action-review")).toContainText(
      "Only your leader",
    );
    await expect(phone.locator("#action-review button.primary")).toHaveCount(0);
  } finally {
    const v = await rpc(page.request, { op: "state", room });
    if (v.state?.phase === "RUNNING")
      await rpc(page.request, {
        op: "command",
        requestId: crypto.randomUUID(),
        room,
        command: { type: "CLOSE", round: 1 },
      });
    await rpc(page.request, { op: "delete", room });
    await Promise.all(devices.map((d) => d.close()));
  }
});
