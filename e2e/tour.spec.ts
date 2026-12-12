import { test, expect, type APIRequestContext } from "@playwright/test";
import { signInTeacher } from "./auth";

const origin = "http://localhost:3000";
test.use({ actionTimeout: 15000 });
const rpc = async (client: APIRequestContext, body: object) =>
  (
    await client.post("/api/classroom", {
      headers: { Origin: origin },
      data: body,
    })
  ).json();

for (const [screen, size] of [
  ["laptop", { width: 1280, height: 720 }],
  ["phone", { width: 390, height: 844 }],
] as const)
  test(`a centre card that arrives during the screen tour waits for it to end (${screen})`, async ({
    page,
    request,
    browser,
  }) => {
    await page.setViewportSize(size);
    await signInTeacher(request);
    const { room } = await rpc(request, {
      op: "create",
      title: "Tour rehearsal",
      rounds: 1,
      duration: 600,
    });
    const germany = await browser.newContext({ baseURL: origin });
    try {
      for (const [client, country] of [
        [page.request, "UK"],
        [germany.request, "Germany"],
      ] as const) {
        const joined = await rpc(client, {
          op: "join",
          room,
          country,
          name: `${country} team`,
        });
        expect(joined.error).toBeUndefined();
      }
      await rpc(request, {
        op: "command",
        room,
        requestId: crypto.randomUUID(),
        command: { type: "START", round: 0 },
      });

      // The round's news card comes first, then the tour.
      await page.goto("/dashboard/" + room);
      const spotlight = page.locator("dialog.spotlight[open]");
      await expect(spotlight).toContainText("World news");
      await spotlight.getByRole("button", { name: /Got it/ }).click();
      const tour = page.getByRole("dialog", { name: /Time and team actions/ });
      await expect(tour).toBeVisible();
      const step = page.locator(".tour-bubble .eyebrow");
      await page.getByRole("button", { name: /^Next/ }).click();
      await expect(step).toContainText(/· 2 \//);

      // Germany attacks mid-tour. The page has the attack once tension moves.
      const meter = page.locator(".tension-track");
      const before = await meter.getAttribute("aria-valuenow");
      const attack = await rpc(germany.request, {
        op: "command",
        room,
        requestId: crypto.randomUUID(),
        command: { type: "ORDER", action: "WAR", target: "UK", round: 1 },
      });
      expect(attack.error).toBeUndefined();
      await expect(meter).not.toHaveAttribute("aria-valuenow", before!, {
        timeout: 15000,
      });

      // The tour stays where it was and the card waits...
      await expect(spotlight).toHaveCount(0);
      await expect(step).toContainText(/· 2 \//);
      // ...until the tour ends. The attack may also have moved tension into a
      // new zone, which has its own card.
      const next = page.locator(".tour-bubble .primary");
      // Every stop's bubble is fully on screen, including the decision cards,
      // which are taller than a laptop screen.
      const bubble = page.locator(".tour-bubble");
      while (!/Start playing/.test(await next.innerText())) {
        await expect(bubble).toBeInViewport({ ratio: 1 });
        await next.click();
      }
      await expect(bubble).toBeInViewport({ ratio: 1 });
      await expect(spotlight).toHaveCount(0);
      await next.click();
      await expect(page.locator(".tour-bubble")).toHaveCount(0);
      const cards: string[] = [];
      while (cards.length < 4) {
        await expect(spotlight).toBeVisible();
        cards.push(await spotlight.innerText());
        if (cards.at(-1)!.includes("Your country was attacked")) break;
        await spotlight.getByRole("button", { name: /Got it/ }).click();
      }
      expect(cards.join("\n")).toContain("Your country was attacked");
    } finally {
      await rpc(request, { op: "delete", room });
      await germany.close();
    }
  });
