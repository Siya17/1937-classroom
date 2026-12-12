import { test, expect, type APIRequestContext } from "@playwright/test";
import { signInTeacher } from "./auth";

const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");

test("the join form shows who is already taken and whether the room is open", async ({
  page,
  request,
  playwright,
}) => {
  test.setTimeout(90000);
  await signInTeacher(request);
  const call = async (client: APIRequestContext, body: object) =>
    (
      await client.post("/api/classroom", {
        headers: { Origin: origin },
        data: body,
      })
    ).json();
  const { room } = await call(request, {
    op: "create",
    title: "Join rehearsal",
    rounds: 1,
    duration: 60,
  });
  const germany = await playwright.request.newContext({ baseURL: origin });
  const stranger = await playwright.request.newContext({ baseURL: origin });
  const france = await playwright.request.newContext({ baseURL: origin });
  const roster = () => call(stranger, { op: "roster", room });
  // Teacher commands must name the round they were issued in.
  const command = async (type: string) => {
    const { state } = await call(request, { op: "state", room });
    const reply = await call(request, {
      op: "command",
      room,
      requestId: crypto.randomUUID(),
      command: { type, round: state.round },
    });
    expect(reply.error).toBeUndefined();
    return reply;
  };

  try {
    // Anyone with the code can ask; nothing is claimed yet.
    expect(await roster()).toMatchObject({ open: true, claimed: [] });
    expect(
      (await call(stranger, { op: "roster", room: "NOSUCHROOM" })).error,
    ).toMatch(/Room not found/);

    expect(
      (await call(germany, { op: "join", room, country: "Germany", name: "G" }))
        .error,
    ).toBeUndefined();
    expect(await roster()).toMatchObject({ open: true, claimed: ["Germany"] });

    await page.goto("/?room=" + room);
    const join = page.locator("#join-classroom");
    await join.getByLabel(/nickname/i).fill("Mai");
    await expect(join.locator('[data-country="Germany"]')).toContainText("1/3");
    await expect(join.locator('[data-country="Germany"] button')).toBeEnabled();
    await expect(join.locator(".illustrated")).toHaveCount(14);
    // Closing the lobby disables joining and says why; reopening restores it.
    await command("LOCK");
    expect(await roster()).toMatchObject({ open: false, claimed: ["Germany"] });
    await page.reload();
    await expect(join.getByText(/closed to new students/)).toBeVisible();
    await expect(join.locator(".illustrated")).toHaveCount(0);
    await command("LOCK");
    expect((await roster()).open).toBe(true);

    // Once play starts, newcomers are turned away as well.
    expect(
      (await call(france, { op: "join", room, country: "France", name: "F" }))
        .error,
    ).toBeUndefined();
    const both = await roster();
    expect(both.open).toBe(true);
    expect([...both.claimed].sort()).toEqual(["France", "Germany"]);
    await command("START");
    const started = await roster();
    expect(started.open).toBe(false);
    expect([...started.claimed].sort()).toEqual(["France", "Germany"]);

    // The page language follows the language buttons.
    const html = page.locator("html");
    await expect(html).toHaveAttribute("lang", "en");
    await page.getByRole("button", { name: "日本語", exact: true }).click();
    await expect(html).toHaveAttribute("lang", "ja");
    await page.getByRole("button", { name: "English", exact: true }).click();
    await expect(html).toHaveAttribute("lang", "en");

    // Finish the one-round game so the room can be deleted.
    await command("CLOSE");
  } finally {
    await Promise.all([
      germany.dispose(),
      stranger.dispose(),
      france.dispose(),
    ]);
    await call(request, { op: "delete", room });
  }
});
