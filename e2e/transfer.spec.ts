import { expect, test } from "@playwright/test";
import { signInTeacher } from "./auth";

const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");
test("a lost swap reply clears the old review and leaves both phones in their new countries", async ({
  page,
  browser,
}) => {
  test.setTimeout(100000);
  expect((await signInTeacher(page.request)).ok()).toBe(true);
  const headers = { Origin: origin };
  const { room } = await (
    await page.request.post("/api/classroom", {
      headers,
      data: { op: "create", rounds: 1, duration: 180, title: "Teacher swap" },
    })
  ).json();
  const phones = await Promise.all(
    ["France", "UK"].map(async (country, i) => {
      const phone = await browser.newPage({
        baseURL: origin,
        viewport: { width: 390, height: 844 },
      });
      await phone.request.post("/api/classroom", {
        headers,
        data: { room, op: "enroll", country, name: i ? "Yuki" : "Ken" },
      });
      return phone;
    }),
  );
  const command = async (type: string) =>
    (
      await page.request.post("/api/classroom", {
        headers,
        data: {
          room,
          op: "command",
          requestId: crypto.randomUUID(),
          command: { type, round: type === "START" ? 0 : 1 },
        },
      })
    ).json();
  try {
    await command("START");
    await Promise.all(
      [page, ...phones].map((p) =>
        p.goto("/dashboard/" + room, { waitUntil: "domcontentloaded" }),
      ),
    );
    await phones[0].locator(".suggestion").first().click();
    await expect(phones[0].locator("#action-review")).toBeVisible();
    await page.locator(".role-panel summary").click();
    await expect(page.locator(".seat-list select")).toHaveCount(0);
    await page.getByRole("button", { name: /Pause round/ }).click();
    await expect(page.locator(".paused-banner")).toBeVisible();
    const select = page.getByLabel(/Move or swap.*Ken/);
    await expect(select).toBeVisible({ timeout: 12000 });
    const value = await select
      .locator("option")
      .filter({ hasText: "Yuki" })
      .getAttribute("value");
    expect(value).toBeTruthy();
    let lost = 0;
    await page.route("**/api/classroom", async (route) => {
      if (route.request().postDataJSON().op !== "move") return route.continue();
      await route.fetch();
      lost++;
      await route.abort("failed");
    });
    page.once("dialog", (dialog) => dialog.accept());
    await select.selectOption(value!);
    await expect(phones[0].locator(".command-header")).toContainText(
      "United Kingdom",
      { timeout: 15000 },
    );
    await expect(phones[1].locator(".command-header")).toContainText("France", {
      timeout: 15000,
    });
    expect(lost).toBe(1);
    await expect(phones[0].locator("#action-review")).toHaveCount(0);
    await expect(
      page
        .locator(".seat-list")
        .filter({ has: page.locator("strong", { hasText: "France" }) })
        .locator(".seat-row > span"),
    ).toContainText("Yuki");
    await phones[0].reload({ waitUntil: "domcontentloaded" });
    await expect(phones[0].locator(".command-header")).toContainText(
      "United Kingdom",
    );
    await expect(phones[0].locator(".role-panel summary")).toContainText(
      "Leader",
    );
  } finally {
    await command("CLOSE");
    await page.request.post("/api/classroom", {
      headers,
      data: { room, op: "delete" },
    });
    await Promise.all(phones.map((p) => p.close()));
  }
});
