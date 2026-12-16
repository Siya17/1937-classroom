import { test, expect } from "@playwright/test";
import { initialState } from "../src/lib/classroom";
import type { RoomView } from "../src/lib/view";

test("the country briefing leads into practice and full illustrations fit each card", async ({
  page,
}, info) => {
  const state = initialState();
  state.countries = state.countries.filter((c) =>
    ["UK", "Japan"].includes(c.name),
  );
  const view: RoomView = {
    gameId: "briefing-test",
    room: "INTRO",
    title: "The 1937 Conference",
    teacher: false,
    country: "UK",
    deviceId: "student",
    assignment: 0,
    version: 1,
    serverNow: Date.now(),
    state,
    devices: [{ country: "UK", id: "student", leader: true, nickname: "Sam" }],
    teams: state.countries.map(({ name }) => ({ name, country: name })),
  };
  await page.route("**/api/classroom", (route) =>
    route.fulfill({ json: { ...view, serverNow: Date.now() } }),
  );
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/dashboard/INTRO", { waitUntil: "domcontentloaded" });
  const intro = page.locator("#country-briefing");
  const practice = page.locator("#solo-practice");
  await expect(intro.locator(".history-columns li")).toHaveCount(8);
  await expect(intro.getByText("Your special power")).toBeVisible();
  await expect(
    page.locator("#country-briefing + #solo-practice"),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await intro.screenshot({ path: info.outputPath("briefing.png") });
  await intro
    .getByRole("button", { name: "Continue to solo practice" })
    .click();
  await expect(practice).toBeFocused();
  await expect(intro.locator(".history-columns")).toBeHidden();
  await expect(
    practice.getByRole("button", { name: "Accept trade" }),
  ).toBeVisible();
  await practice.screenshot({ path: info.outputPath("practice.png") });
  await page.setViewportSize({ width: 320, height: 740 });
  await intro.locator("summary").first().click();
  await page.locator(".room-settings summary").click();
  await page.getByRole("button", { name: "日本語", exact: true }).click();
  await expect(intro.getByText("1937年のイギリス")).toBeVisible();
  await expect(intro.locator(".history-columns li")).toHaveCount(8);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await intro.screenshot({ path: info.outputPath("phone.png") });
  await page.getByRole("button", { name: "English", exact: true }).click();
  state.phase = "RUNNING";
  state.round = 1;
  state.deadline = Date.now() + 180000;
  view.version++;
  await page.reload({ waitUntil: "domcontentloaded" });
  const cards = page.locator(".suggestions");
  await expect(cards).toBeVisible();
  await expect(practice).toHaveCount(0);
  for (const width of [320, 390, 820, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    await cards.scrollIntoViewIfNeeded();
    await cards
      .locator("img")
      .evaluateAll((images) =>
        Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
      );
    expect(
      await cards
        .locator(".move-art img")
        .evaluateAll(
          (images) =>
            images.length > 0 &&
            images.every(
              (img) =>
                getComputedStyle(img).objectFit === "contain" &&
                img.clientHeight >= 80,
            ),
        ),
    ).toBe(true);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await cards.screenshot({
      path: info.outputPath("cards-" + width + ".png"),
    });
  }
  await cards.locator(".move-card").first().click();
  await expect(page.locator("#action-review .move-art img")).toBeVisible();
  await page
    .locator("#action-review")
    .screenshot({ path: info.outputPath("review.png") });
});
