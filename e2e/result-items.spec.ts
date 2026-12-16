import { expect, test } from "@playwright/test";
import { checkContrast } from "./contrast";

test("language is exclusive and saved on this device", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("1937-language") === null)
      localStorage.setItem("1937-language", JSON.stringify("dual"));
  });
  await page.goto("/");
  const options = page.locator(".mast nav button");
  await expect(options).toHaveText(["English", "日本語"]);
  await expect(options.first()).toHaveAttribute("aria-pressed", "true");
  const mission = page.locator(".mission h1");
  await expect(mission).toHaveText("Lead your country. Shape the next round.");
  await options.last().click();
  await expect(mission).toHaveText("国を導き、次のラウンドを動かす。");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(mission).toHaveText("国を導き、次のラウンドを動かす。");
  await options.first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("result items explain the change without leaving practice", async ({
  page,
}, info) => {
  await page.goto("/");
  for (const [language, width] of [
    ["English", 1280],
    ["English", 320],
    ["日本語", 390],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    if (language === "日本語")
      await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("button", { name: language, exact: true }).click();
    await page
      .getByRole("button", { name: /Try a practice decision|行動を1つ練習/ })
      .click();
    const practice = page.locator(".training-modal"),
      result = practice.locator(".decision-result");
    const choices = practice.locator(".practice-grid");
    await expect(choices).toContainText("70%");
    await expect(choices).toContainText("30%");
    await expect(practice.locator(".empire-stats .resource-item")).toHaveCount(
      6,
    );
    await expect(
      choices.locator(".item-dip").first().locator(".."),
    ).toContainText(/Diplomatic influence|外交力/);
    await expect(choices.locator(".item-dip")).toHaveCount(2);
    await expect(choices.locator(".item-TRADE")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const influence = practice.locator(".empire-stats button:has(.item-dip)");
    await influence.click();
    await expect(practice.locator(".empire-stats aside strong")).toContainText(
      /Diplomatic influence|外交力/,
    );
    await checkContrast(
      practice.locator(
        ".empire-stats aside, .empire-stats aside strong, .empire-stats button[aria-expanded=true] :is(b,small), .practice-grid :is(h3,strong,.item-value,.primary)",
      ),
    );
    await practice.screenshot({
      path: info.outputPath("practice-" + width + ".png"),
    });
    await influence.click();
    await expect(choices.locator('[data-change="loss"] .item-dip')).toHaveCount(
      2,
    );
    await expect(
      choices.locator('[data-change="gain"] .item-tension'),
    ).toHaveCount(1);
    expect(
      await choices
        .locator("article")
        .evaluateAll((cards) =>
          cards.every((el) => el.scrollWidth <= el.clientWidth),
        ),
    ).toBe(true);
    await choices.screenshot({
      path: info.outputPath("choices-" + width + ".png"),
    });
    await practice.getByRole("button", { name: /^Develop|発展させる/ }).click();
    if (width === 1280)
      await practice.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(result.locator(".roll-reveal strong")).toHaveText(
      /(Roll|出目) (10|[1-9])$/,
    );
    await expect(result.locator(".delta-row button")).toHaveCount(3);
    await expect(result.locator(".loss")).toHaveText("−2");
    await expect(result.locator(".same")).toHaveText("±0");
    await expect(result.locator(".gain")).toHaveText(/\+[12]/);
    await checkContrast(
      result.locator(".delta-row small, .practice-outcome strong"),
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    expect(
      await result.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await result.screenshot({
      path: info.outputPath("develop-" + width + ".png"),
    });
    const gauge = result.getByRole("button", {
      name: /World tension|世界の緊張度/,
    });
    await gauge.click();
    await expect(result.locator(".item-help")).toContainText("10");
    await gauge.click();
    await expect(result.locator(".item-help")).toHaveCount(0);
    await result.locator(".estimate-line summary").click();
    await expect(result.locator(".estimate-line p")).toBeVisible();
    await practice
      .getByRole("button", { name: /Try again|もう一度試す/ })
      .click();
    await practice
      .getByRole("button", { name: /Accept trade|貿易に合意/ })
      .click();
    await expect(result.locator(".roll-reveal")).toHaveCount(0);
    await expect(result.locator(".delta-row .gain")).toHaveCount(2);
    await result.screenshot({
      path: info.outputPath("trade-" + width + ".png"),
    });
    await page.keyboard.press("Escape");
  }
});
