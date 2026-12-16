import { expect, test, type APIRequestContext } from "@playwright/test";
import { signInTeacher } from "./auth";

const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");

test("the teacher admits late students, holds the recap, finishes early and deletes only stopped games", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(120000);
  const teacher = page.request;
  expect((await signInTeacher(teacher)).ok()).toBe(true);
  let room = "";
  const rpc = async (client: APIRequestContext, data: object) =>
    (
      await client.post("/api/classroom", {
        headers: { Origin: origin },
        data: { room: room || undefined, ...data },
      })
    ).json();
  const command = (type: string, round: number) =>
    rpc(teacher, {
      op: "command",
      command: { type, round },
      requestId: crypto.randomUUID(),
    });
  const guests = await Promise.all(
    Array.from({ length: 5 }, () => browser.newContext({ baseURL: origin })),
  );
  const [leader, partner, second, third, late] = guests;
  const enroll = (client: APIRequestContext, name: string, country = "UK") =>
    rpc(client, { op: "enroll", name, country });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const create = async () => {
    room = (await rpc(teacher, { op: "create", automatic: true })).room;
    expect(room).toBeTruthy();
    await enroll(leader.request, "Aki");
    await enroll(partner.request, "Kai", "Japan");
    const started = await command("START", 0);
    expect(started.state.phase).toBe("RUNNING");
    await page.goto("/dashboard/" + room, { waitUntil: "domcontentloaded" });
    await expect(button("Add students")).toBeEnabled();
    return started;
  };
  try {
    const started = await create();
    expect((await rpc(teacher, { op: "delete" })).error).toMatch(/Pause/);
    await expect(button("Delete this game permanently")).toHaveCount(0);
    expect((await enroll(late.request, "Mai")).error).toMatch(/closed/);
    await button("Add students").click();
    await expect(
      page.getByRole("img", { name: "Classroom joining code" }),
    ).toBeVisible();
    expect((await enroll(late.request, "Mai", "France")).error).toBeTruthy();
    expect((await enroll(second.request, "Ken")).error).toBeUndefined();
    expect((await enroll(third.request, "Nana")).error).toBeUndefined();
    expect((await enroll(late.request, "Mai")).error).toMatch(/Full/);
    await page.locator(".role-panel summary").click();
    const uk = page.locator(".seat-list").filter({ hasText: "United Kingdom" });
    await expect(uk).toContainText("3/3", { timeout: 15000 });
    page.once("dialog", (d) => d.accept());
    await uk.getByRole("button", { name: "+ Seat", exact: true }).click();
    await expect(uk).toContainText("3/4");
    const phone = await late.newPage();
    await phone.goto("/?room=" + room, { waitUntil: "domcontentloaded" });
    await expect(phone.locator("[data-country]")).toHaveCount(2);
    await phone.getByLabel("Nickname").fill("Mai");
    await phone.locator('[data-country="UK"] button').click();
    await expect(phone).toHaveURL(/dashboard/);
    const joined = await rpc(late.request, { op: "state" });
    expect(joined.country).toBe("UK");
    expect(joined.state.deadline).toBe(started.state.deadline);
    expect(joined.state.countries).toEqual(started.state.countries);
    expect(
      joined.devices.find((d: { leader: boolean }) => d.leader).nickname,
    ).toBe("Aki");
    await page.locator(".role-panel summary").click();
    await button("Close joining").click();
    await expect(button("Add students")).toBeVisible();
    expect((await rpc(leader.request, { op: "roster" })).open).toBe(false);
    await button("Pause after this round").click();
    await expect(button("Pause scheduled · Cancel")).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await button("Close round early").click();
    await expect(button("Start next round")).toBeVisible();
    await expect(button("Resume recap")).toBeVisible();
    const held = await rpc(teacher, { op: "state" });
    expect(held.state.deadline).toBeNull();
    expect((await rpc(leader.request, { op: "delete" })).error).toMatch(
      /Teacher/,
    );
    await page
      .locator(".main-workspace")
      .screenshot({ path: info.outputPath("teacher-recap.png") });
    page.once("dialog", (d) => d.accept());
    await button("Finish game early").click();
    await expect(page.locator(".winner").first()).toBeVisible();
    await expect(phone.locator(".winner").first()).toBeVisible({
      timeout: 15000,
    });
    expect((await rpc(teacher, { op: "state" })).state.summaries).toHaveLength(
      1,
    );
    await rpc(teacher, { op: "delete" });
    room = "";
    await create();
    await button("Pause round").click();
    const remove = button("Delete this game permanently");
    await expect(remove).toBeEnabled();
    expect(
      (await rpc(teacher, { op: "delete", gameId: started.gameId })).error,
    ).toMatch(/changed/);
    page.once("dialog", (d) => d.accept("WRONG-CODE"));
    await remove.click();
    await expect(page.getByText(/Nothing was deleted/)).toBeVisible();
    expect((await rpc(teacher, { op: "state" })).state.phase).toBe("PAUSED");
    page.once("dialog", (d) => d.accept(room));
    await remove.click();
    await expect(page).toHaveURL(origin + "/");
    expect((await rpc(teacher, { op: "state" })).error).toMatch(
      /Room not found/,
    );
    room = "";
  } finally {
    if (room) {
      const state = (await rpc(teacher, { op: "state" })).state;
      if (state?.deadline) await command("PAUSE", state.round);
      await rpc(teacher, { op: "delete" });
    }
    await Promise.all(guests.map((g) => g.close()));
  }
});
