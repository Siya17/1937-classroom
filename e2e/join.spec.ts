import { test, expect, type APIRequestContext } from "@playwright/test";

const origin = "http://localhost:3000";

test("the join form shows who is already taken and whether the room is open", async ({
  page,
  request,
  playwright,
}) => {
  test.setTimeout(90000);
  await request.post("/api/auth/sign-in/email", {
    headers: { Origin: origin },
    data: {
      email: process.env.TEACHER_EMAIL,
      password: process.env.TEACHER_PASSWORD,
    },
  });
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
    expect(await roster()).toEqual({ open: true, claimed: [] });
    expect(
      (await call(stranger, { op: "roster", room: "NOSUCHROOM" })).error,
    ).toMatch(/Room not found/);

    expect(
      (await call(germany, { op: "join", room, country: "Germany", name: "G" }))
        .error,
    ).toBeUndefined();
    expect(await roster()).toEqual({ open: true, claimed: ["Germany"] });

    // In the browser the claimed country is greyed out and not preselected.
    await page.goto(`/?room=${room}`);
    const join = page.locator("#join-classroom");
    // The rejoin form further down has its own country list; ignore it.
    const country = join.locator("select[name='country']").first();
    const taken = country.locator("option[value='Germany']");
    await expect(taken).toBeDisabled();
    await expect(taken).toContainText(/Taken/);
    await expect(country).not.toHaveValue("Germany");
    await expect(
      join.getByRole("button", { name: /Claim country/ }),
    ).toBeEnabled();

    // Closing the lobby disables joining and says why; reopening restores it.
    await command("LOCK");
    expect(await roster()).toEqual({ open: false, claimed: ["Germany"] });
    await page.reload();
    await expect(join.getByText(/closed to new teams/)).toBeVisible();
    await expect(
      join.getByRole("button", { name: /Claim country/ }),
    ).toBeDisabled();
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
