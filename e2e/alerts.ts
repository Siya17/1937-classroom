import type { Page } from "@playwright/test";

/**
 * Closes whatever stands between a test and the page: centre cards (each
 * waits for "Got it") and the first-round screen tour. Corner cards stay, as
 * they do not block anything.
 */
export async function dismissAlerts(page: Page) {
  const spotlight = page.locator("dialog.spotlight[open]"),
    skip = page.getByRole("button", { name: /Skip tour/ });
  for (let i = 0; i < 12; i++) {
    if (await spotlight.isVisible()) {
      await spotlight.getByRole("button", { name: /Got it/ }).click();
      continue;
    }
    if (await skip.isVisible()) {
      await skip.click();
      continue;
    }
    // Nothing is showing; the tour can follow the last card a moment later.
    await page.waitForTimeout(400);
    if (!(await spotlight.isVisible()) && !(await skip.isVisible())) return;
  }
}
