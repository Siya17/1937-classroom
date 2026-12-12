import { test, expect, type APIRequestContext } from "@playwright/test";
import { signInTeacher } from "./auth";
import { dismissAlerts } from "./alerts";
const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");
async function rpc(client: APIRequestContext, body: Record<string, unknown>) {
  return (
    await client.post("/api/classroom", {
      headers: { Origin: origin },
      data: body,
    })
  ).json();
}
test("mission and isolated practice work without real commands", async ({
  page,
}) => {
  let commands = 0;
  page.on("request", (req) => {
    if (req.url().endsWith("/api/classroom")) {
      try {
        if (req.postDataJSON()?.op === "command") commands++;
      } catch {}
    }
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Lead your country/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Try a practice decision/ }).click();
  const practice = page.getByRole("dialog", { name: /Practice tutorial/ });
  await page.keyboard.press("Tab");
  expect(
    await practice.evaluate((dialog) =>
      dialog.contains(document.activeElement),
    ),
  ).toBe(true);
  await practice.getByRole("button", { name: /Accept trade/ }).click();
  await expect(practice.locator(".delta-row")).toContainText("3 → 2");
  await practice.getByRole("button", { name: /Try again/ }).click();
  await practice.getByRole("button", { name: /^Develop/ }).click();
  await expect(practice.locator(".delta-row")).toContainText("7 → 5");
  expect(commands).toBe(0);
  await page.keyboard.press("Escape");
  await expect(practice).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Try a practice decision/ }),
  ).toBeFocused();
  await page.getByRole("button", { name: "日本語", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await page.goto("/?room=MISSING-CLASSROOM");
  const join = page.locator("#join-classroom");
  await expect(join.getByLabel("ルームコード").first()).toHaveValue(
    "MISSING-CLASSROOM",
  );
  await expect(join.getByRole("alert")).toContainText("ルームコード");
});
test("briefing, decision draft, offer notification, device-local read state and mobile layout", async ({
  page,
  request,
  browser,
}) => {
  await signInTeacher(request);
  const { room } = await rpc(request, {
    op: "create",
    title: "Student clarity rehearsal",
    duration: 180,
    rounds: 1,
  });
  await page.goto("/?room=" + room, { waitUntil: "domcontentloaded" });
  const join = page.locator("#join-classroom");
  await join.getByLabel(/nickname/i).fill("Aki");
  await join.locator('[data-country="UK"] button').click();
  await page.getByRole("button", { name: /Accept trade/ }).click();
  await expect(page.locator(".training .decision-result")).toContainText(
    "3 → 2",
  );
  await expect(page.getByText(/Reach 9 economy/).first()).toBeVisible();
  await page.getByText(/Classroom settings/).click();
  await expect(page.getByRole("button", { name: /Sound off/ })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.getByText(/Classroom settings/).click();
  const second = await browser.newContext({ baseURL: origin });
  await rpc(second.request, {
    op: "enroll",
    room,
    country: "UK",
    name: "Mei",
  });
  const france = await browser.newContext({ baseURL: origin });
  await rpc(france.request, {
    op: "join",
    room,
    country: "France",
    name: "France team",
  });
  await rpc(request, {
    op: "command",
    room,
    requestId: crypto.randomUUID(),
    command: { type: "START", round: 0 },
  });
  await expect(page.locator(".suggestion").first()).toBeEnabled({
    timeout: 15000,
  });
  await expect(page.locator(".round-event .event-name")).toBeVisible();
  await expect(page.locator("dialog.spotlight[open]")).toHaveCount(0);
  await page.locator(".action-menu summary").click();
  const card = page
    .locator(".decision-card")
    .filter({ hasText: "Grow your economy" });
  await card.getByRole("button", { name: /Grow your economy/ }).click();
  await expect(page.locator("#action-review")).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const proposed = await rpc(france.request, {
    op: "command",
    room,
    requestId: crypto.randomUUID(),
    command: { type: "PROPOSE", action: "ALLIANCE", target: "UK", round: 1 },
  });
  expect(proposed.error).toBeUndefined();
  await expect(page.locator(".notification-banner")).toContainText("France");
  await expect(page.locator(".room-navigation .badge")).toHaveText("1");
  await expect(page.locator("#action-review")).toBeVisible();
  await page
    .locator(".notification-banner")
    .getByRole("button", { name: /Review offer/ })
    .click();
  await expect(
    page.getByRole("button", { name: /Accept this agreement/ }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: /Classroom navigation/ })
    .getByRole("button", { name: /^Decisions/ })
    .click();
  await expect(page.locator("#action-review")).toBeVisible();
  await expect(page.locator(".notification-offer")).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Student clarity rehearsal" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Enter the command room/ }),
  ).toHaveCount(0);
  await expect(page.locator(".notification-card")).toHaveCount(0);
  // Dismissed centre cards and the finished tour stay closed after a reload.
  await expect(page.locator("dialog.spotlight[open]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Skip tour/ })).toHaveCount(0);
  const teammate = await second.newPage();
  await teammate.goto("/dashboard/" + room);
  await expect(teammate.locator(".notification-offer")).toContainText("France");
  await expect(teammate.locator(".round-event")).toBeVisible();
  await teammate.setViewportSize({ width: 320, height: 720 });
  await teammate.evaluate(async () => {
    document.documentElement.style.fontSize = "120%";
    await document.fonts.ready;
  });
  expect(
    await teammate.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await teammate.getByRole("button", { name: /^Diplomacy/ }).click();
  await expect(
    teammate.getByRole("button", { name: /Accept this agreement/ }),
  ).toHaveCount(0);
  await page
    .getByRole("navigation", { name: /Classroom navigation/ })
    .getByRole("button", { name: /Diplomacy/ })
    .click();
  await page.getByRole("button", { name: /Accept this agreement/ }).click();
  await expect(page.locator(".settled").first()).toContainText("Accepted");
  await expect(page.locator(".decision-result")).toContainText("France");
  await expect(teammate.locator(".decision-result")).toContainText("France", {
    timeout: 12000,
  });
  expect(await teammate.locator(".decision-result").textContent()).toEqual(
    await page.locator(".decision-result").textContent(),
  );
  await dismissAlerts(page);
  await expect(
    teammate
      .getByRole("navigation", { name: /Classroom navigation/ })
      .getByRole("button", { name: /Diplomacy/ })
      .locator(".badge"),
  ).toHaveCount(0);
  await page
    .getByRole("navigation", { name: /Classroom navigation/ })
    .getByRole("button", { name: /^Decisions/ })
    .click();
  await page.screenshot({
    path: "test-results/redesign-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/redesign-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  const visible = await page.locator("body").innerText();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const fonts = await page.evaluate(() =>
    Array.from(document.fonts)
      .filter((f) => f.status === "loaded")
      .map((f) => f.family.replaceAll('"', "")),
  );
  expect(fonts).toEqual(
    expect.arrayContaining([
      "Source Serif 4 Variable",
      "Source Sans 3 Variable",
      "Noto Sans JP Variable",
      "Noto Serif JP Variable",
    ]),
  );
  expect(visible).not.toMatch(/\b(Econ|Mil|Pol|Dip|VP|d6|BUILD_ECON)\b/);
  await rpc(request, {
    op: "command",
    room,
    requestId: crypto.randomUUID(),
    command: { type: "CLOSE", round: 1 },
  });
  await rpc(request, { op: "delete", room });
  await france.close();
  await second.close();
});
