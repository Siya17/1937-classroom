import { checkContrast } from "./contrast";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { signInTeacher } from "./auth";
import { atlas } from "../src/lib/empire";

const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");
test("a map turn holds an action privately, then reveals the route and restores the city", async ({
  page,
  browser,
  playwright,
}, info) => {
  test.setTimeout(130000);
  const teacher = page.request;
  expect((await signInTeacher(teacher)).ok()).toBe(true);
  const post = async (client: APIRequestContext, data: object) =>
    (
      await client.post("/api/classroom", { headers: { Origin: origin }, data })
    ).json();
  const { room } = await post(teacher, {
    op: "create",
    title: "The World Conference",
    duration: 240,
    rounds: 1,
  });
  expect(room).toBeTruthy();
  const uk = await browser.newContext({
    baseURL: origin,
    viewport: { width: 390, height: 844 },
  });
  const japan = await browser.newContext({
    baseURL: origin,
    viewport: { width: 320, height: 568 },
  });
  const others: APIRequestContext[] = [];
  const command = (type: string, round: number) =>
    post(teacher, {
      op: "command",
      room,
      requestId: crypto.randomUUID(),
      command: { type, round },
    });
  try {
    for (const country of Object.keys(atlas)) {
      const client =
        country === "UK"
          ? uk.request
          : country === "Japan"
            ? japan.request
            : await playwright.request.newContext({ baseURL: origin });
      if (client !== uk.request && client !== japan.request)
        others.push(client);
      expect(
        (
          await post(client, {
            op: "enroll",
            room,
            country,
            name: "Student" + country,
          })
        ).error,
      ).toBeUndefined();
    }
    expect((await command("START", 0)).state.round).toBe(1);
    const phone = await uk.newPage(),
      partner = await japan.newPage();
    await Promise.all(
      [phone, partner, page].map((p) =>
        p.goto("/dashboard/" + room, { waitUntil: "domcontentloaded" }),
      ),
    );
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.getByRole("button", { name: /Projection view/ }).click();
    await expect(page.locator(".atlas-pin")).toHaveCount(14);
    await page.screenshot({ path: info.outputPath("class-map.png") });
    await expect(phone.locator(".atlas-world > .atlas-map button")).toHaveCount(
      13,
    );
    const menu = phone.locator(".action-menu");
    await menu.locator("summary").click();
    const groups = [
      ["develop", "military", "politics", "diplomacy"],
      ["trade", "diplomacy"],
      ["diplomacy", "special", "military"],
      ["special"],
    ];
    for (const [i, expected] of groups.entries()) {
      await menu.locator(".decision-categories button").nth(i).click();
      const cards = menu.locator(".move-card");
      await expect(cards).toHaveCount(expected.length);
      expect(
        await cards.evaluateAll((nodes) =>
          nodes.map((el) => el.getAttribute("data-move")),
        ),
      ).toEqual(expected);
      expect(
        await cards.evaluateAll((nodes) =>
          nodes.every((el) => el.clientWidth >= el.scrollWidth),
        ),
      ).toBe(true);
      if (i === 1) await expect(cards.last()).toContainText("−1~2");
      await checkContrast(
        menu.locator(".move-card :is(.move-label, .item-value)"),
      );
      await menu
        .locator(".decision-grid")
        .screenshot({ path: info.outputPath("actions-" + i + ".png") });
      if (i === 0) {
        const colours = await cards.evaluateAll((nodes) =>
          nodes.map(
            (el) =>
              getComputedStyle(el.querySelector(".move-label")!)
                .backgroundColor,
          ),
        );
        expect(new Set(colours).size).toBe(4);
        await phone.setViewportSize({ width: 1280, height: 900 });
        await menu
          .locator(".decision-grid")
          .screenshot({ path: info.outputPath("desktop-actions.png") });
        await phone.setViewportSize({ width: 390, height: 844 });
      }
    }
    await menu.locator("summary").click();
    await phone
      .locator(".atlas-world > .atlas-map")
      .getByRole("button", { name: /Japan/ })
      .click();
    await expect(phone.locator("dialog[open] h2")).toContainText("Japan");
    await phone.screenshot({ path: info.outputPath("choose-partner.png") });
    await phone.keyboard.press("Escape");
    await phone
      .locator(".atlas-world > .crest-row")
      .getByRole("button", { name: /Japan/ })
      .click();
    await phone
      .getByRole("dialog")
      .getByRole("button", { name: /Trade/ })
      .click();
    await expect(phone.locator("#action-review select")).toHaveValue("Japan");
    await expect(phone.locator("#action-review")).toHaveAttribute(
      "data-move",
      "trade",
    );
    const terms = phone.locator("#action-review .preview-gains");
    const cost = terms.getByRole("button", { name: /Diplomatic influence/ });
    await expect(cost).toContainText("−1");
    await cost.click();
    await expect(cost).toHaveAttribute("aria-expanded", "true");
    await cost.click();
    await expect(terms.locator(".item-econ")).toBeVisible();
    await expect(terms.locator(".item-tension")).toBeVisible();
    await checkContrast(
      phone.locator(
        "#action-review :is(h2, summary, label, select, button, p, .preview-gains > span, .item-line)",
      ),
    );
    const displayedTerms = await terms.textContent();
    await phone
      .locator("#action-review")
      .screenshot({ path: info.outputPath("trade-panel.png") });
    await phone.screenshot({ path: info.outputPath("review-trade.png") });
    await expect(phone.locator(".route-held")).toHaveCount(0);
    await phone.locator("#action-review .primary").click();
    await expect(phone.locator(".route-held").first()).toBeAttached();
    await expect(phone.locator(".result-strip")).toContainText("Pending");
    await expect(page.locator(".route-held")).toHaveCount(0);
    const publicRoom = await post(teacher, {
      room,
      op: "state",
      projection: true,
    });
    expect(publicRoom.studentCount).toBe(14);
    expect(publicRoom.devices).toBeUndefined();
    expect(publicRoom.state.proposals).toEqual([]);
    expect(
      publicRoom.state.events.some(
        (e: { visibleTo?: string[] }) => e.visibleTo,
      ),
    ).toBe(false);
    await expect(partner.locator(".suggestion").first()).toContainText(
      "Incoming offer",
      { timeout: 12000 },
    );
    await partner.locator(".suggestion").first().click();
    await expect(partner.locator(".dispatch.move-panel")).toHaveAttribute(
      "data-move",
      "trade",
    );
    await partner
      .locator(".dispatch.move-panel")
      .screenshot({ path: info.outputPath("incoming.png") });
    await expect(partner.locator(".dispatch .preview-gains")).toHaveText(
      displayedTerms!,
    );
    await partner
      .getByRole("button", { name: /Accept this agreement/ })
      .click();
    for (const client of [phone, partner]) {
      await expect(client.locator(".result-strip")).toContainText("Agreed", {
        timeout: 12000,
      });
      expect(
        await client.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(client.viewportSize()!.width);
    }
    await expect(page.locator(".route-agreed")).toHaveCount(1, {
      timeout: 12000,
    });
    await expect(phone.locator('[data-site="trade"]')).toBeVisible();
    await phone.screenshot({
      path: info.outputPath("phone-trade.png"),
      fullPage: true,
    });
    await phone.reload();
    await expect(phone.locator('[data-site="trade"]')).toBeVisible();
    await expect(phone.locator(".built,.route-flash")).toHaveCount(0);
    await expect(phone.locator(".result-strip")).toContainText("Agreed");
    await phone.locator(".result-strip > summary").click();
    await expect(phone.locator(".result-strip .delta-row")).toBeVisible();
    await page.screenshot({ path: info.outputPath("trade-map.png") });
  } finally {
    const state = (await post(teacher, { op: "state", room })).state;
    if (["RUNNING", "PAUSED"].includes(state?.phase)) await command("CLOSE", 1);
    await post(teacher, { op: "delete", room });
    await Promise.all([
      uk.close(),
      japan.close(),
      ...others.map((c) => c.dispose()),
    ]);
  }
});
