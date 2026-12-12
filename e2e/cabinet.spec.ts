import { expect, test, type APIRequestContext } from "@playwright/test";
import { signInTeacher } from "./auth";
const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");
test("a student joins, practises, and sees the same public deal on the projector", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(125000);
  const teacher = page.request;
  expect((await signInTeacher(teacher)).ok()).toBe(true);
  const room: string = (
    await (
      await teacher.post("/api/classroom", {
        data: {
          op: "create",
          rounds: 1,
          duration: 180,
          title: "The 1937 Conference",
        },
        headers: { Origin: origin },
      })
    ).json()
  ).room;
  const post = async (client: APIRequestContext, data: object) =>
    (
      await client.post("/api/classroom", {
        data: { room, ...data },
        headers: { Origin: origin },
      })
    ).json();

  const pupil = await browser.newContext({
    baseURL: origin,
    viewport: { width: 320, height: 740 },
    reducedMotion: "reduce",
  });
  const partner = await browser.newContext({ baseURL: origin });
  const phone = await pupil.newPage();
  const cmd = (client: APIRequestContext, type: string, fields = {}) =>
    post(client, {
      op: "command",
      requestId: crypto.randomUUID(),
      command: { type, round: type === "START" ? 0 : 1, ...fields },
    });
  try {
    await phone.goto("/?room=" + room, { waitUntil: "domcontentloaded" });
    await expect(phone.locator(".illustrated")).toHaveCount(14);
    for (const width of [320, 390]) {
      await phone.setViewportSize({ width, height: 844 });
      for (const name of ["English", "日本語", "EN / 日本語"]) {
        await phone.getByRole("button", { name, exact: true }).click();
        await phone.evaluate(async () => {
          await document.fonts.ready;
        });
        await phone.screenshot({ path: info.outputPath("entry.png") });
        expect(
          await phone.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
      }
    }
    await phone.getByLabel(/nickname/i).fill("PrivateName");
    await phone.screenshot({ path: info.outputPath("country.png") });
    await phone.locator('[data-country="UK"] button').click();
    await expect(phone.locator(".training")).toBeVisible();
    await phone.screenshot({ path: info.outputPath("training.png") });
    await phone.getByRole("button", { name: /Accept trade/ }).click();
    await expect(phone.locator(".decision-result")).toContainText("8 → 9");
    await post(partner.request, {
      op: "enroll",
      country: "Japan",
      name: "OtherStudent",
    });
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/dashboard/" + room, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Projection view/ }).click();
    await expect(page.locator(".projected")).not.toContainText("PrivateName");
    await cmd(teacher, "START");
    await expect(page.locator(".newswire")).toBeVisible({ timeout: 12000 });
    await expect(phone.locator(".training")).toHaveCount(0, { timeout: 12000 });
    await expect(phone.locator(".suggestion").first()).toBeVisible();
    await phone.screenshot({
      path: info.outputPath("choices.png"),
      fullPage: true,
    });
    const offer = await cmd(partner.request, "PROPOSE", {
      action: "TRADE",
      target: "UK",
    });
    expect(offer.error).toBeUndefined();
    await expect(phone.locator(".suggestion").first()).toContainText(
      "Incoming offer",
      { timeout: 12000 },
    );
    await cmd(pupil.request, "ACCEPT", {
      proposalId: offer.state.proposals[0].id,
    });
    const wire = page.locator(".newswire");
    await expect(wire).toContainText("Peacemaker", { timeout: 12000 });
    await page.screenshot({ path: info.outputPath("bulletin.png") });
    await expect(page.locator(".projected")).not.toContainText(
      /PrivateName|OtherStudent/,
    );
    await expect(phone.locator(".decision-result")).toContainText("Japan", {
      timeout: 12000,
    });
    await cmd(teacher, "CLOSE");
    await expect(page.locator(".winner")).toBeVisible({ timeout: 12000 });
    await expect(page.locator(".honours")).toContainText("Peacemaker");
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.screenshot({ path: info.outputPath("verdict.png") });
    await expect(phone.locator(".winner")).toBeVisible({ timeout: 12000 });
    expect(
      await phone.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  } finally {
    if (
      ["PAUSED", "RUNNING"].includes(
        (await post(teacher, { op: "state" })).state?.phase,
      )
    )
      await cmd(teacher, "CLOSE");
    await post(teacher, { op: "delete" });
    await pupil.close();
    await partner.close();
  }
});
