import { expect, test, type APIRequestContext } from "@playwright/test";
import { signInTeacher } from "./auth";
import { cursorOf } from "../src/lib/sync";

const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");

test("race the last seat, override capacity, recover a phone and swap during a private negotiation", async ({
  page,
  playwright,
}) => {
  test.setTimeout(150000);
  const teacher = page.request;
  expect((await signInTeacher(teacher)).ok()).toBe(true);
  const room: string = (
    await (
      await teacher.post("/api/classroom", {
        data: { op: "create", automatic: true, title: "Cabinet rehearsal" },
        headers: { Origin: origin },
      })
    ).json()
  ).room;
  const post = async (client: APIRequestContext, data: object) =>
    (
      await client.post("/api/classroom", {
        data: { room, ...data },
        headers: { Origin: origin },
      })
    ).json();

  const phones = await Promise.all(
    Array.from({ length: 7 }, () =>
      playwright.request.newContext({ baseURL: origin }),
    ),
  );
  const [ken, aki, yuki, a, b, japan, fresh] = phones;
  const state = (client: APIRequestContext) => post(client, { op: "state" });
  const join = (client: APIRequestContext, name: string, country = "UK") =>
    post(client, { op: "enroll", name, country });
  const command = (
    client: APIRequestContext,
    type: string,
    fields = {},
    assignment = 0,
  ) =>
    post(client, {
      op: "command",
      assignment,
      requestId: crypto.randomUUID(),
      command: { type, round: type === "START" ? 0 : 1, ...fields },
    });
  try {
    await join(ken, "Ken", "France");
    await join(aki, "Aki");
    await join(yuki, "Yuki");
    expect((await join(a, "Yuki")).error).toMatch(/nickname/);
    const race = await Promise.all([join(a, "Aya"), join(b, "Bea")]);
    expect(race.filter((r) => r.error)).toHaveLength(1);
    const loser = race[0].error ? a : b;
    const roster = await post(fresh, { op: "roster" });
    expect(
      roster.seats.find((t: { country: string }) => t.country === "UK").count,
    ).toBe(3);
    expect(JSON.stringify(roster)).not.toContain("Yuki");
    expect(
      (await post(ken, { op: "capacity", country: "UK", capacity: 4 })).error,
    ).toBeTruthy();
    await post(teacher, { op: "capacity", country: "UK", capacity: 4 });
    expect((await join(loser, "Late")).error).toBeUndefined();
    await join(japan, "Hana", "Japan");
    const id = (await state(ken)).deviceId;
    await join(ken, "Another", "UK");
    expect((await state(ken)).deviceId).toBe(id);
    const practice = await post(ken, { op: "practice", assignment: 0 });
    expect(practice.success).toBe(true);
    const lobby = await state(teacher);
    expect(
      lobby.devices.filter((d: { practiceDone: boolean }) => d.practiceDone),
    ).toHaveLength(1);
    expect(lobby.state.events).toHaveLength(0);
    const yukiId = (await state(yuki)).deviceId;
    const swap = {
      op: "move",
      deviceId: id,
      country: "France",
      assignment: 0,
      destination: "UK",
      swapId: yukiId,
      swapAssignment: 0,
    };
    await command(teacher, "START");
    const held = await command(ken, "PROPOSE", {
      action: "TRADE",
      target: "Japan",
    });
    expect(held.state.proposals).toHaveLength(1);
    expect((await post(teacher, swap)).error).toMatch(/Pause/);
    const paused = await command(teacher, "PAUSE");
    expect((await post(teacher, { ...swap, swapId: undefined })).error).toMatch(
      /swap/,
    );
    expect((await post(teacher, swap)).success).toBe(true);
    expect((await post(teacher, swap)).error).toBeTruthy();
    const next = await post(ken, { op: "state", since: cursorOf(held) });
    expect(next.delta).toBeUndefined();
    expect(next.country).toBe("UK");
    expect(next.state.proposals).toHaveLength(0);
    expect(
      next.state.events.some((e: { visibleTo?: string[] }) =>
        e.visibleTo?.includes("France"),
      ),
    ).toBe(false);
    const moved = await state(yuki);
    expect(moved.country).toBe("France");
    expect(moved.devices[0].leader).toBe(true);
    const after = await state(teacher);
    expect(after.state).toEqual(paused.state);
    expect(
      after.devices.filter((d: { leader: boolean }) => d.leader),
    ).toHaveLength(3);
    await command(teacher, "RESUME");
    expect(
      (await command(yuki, "ORDER", { action: "BUILD_POL" })).error,
    ).toMatch(/Assignment/);
    expect(
      (
        await command(japan, "ACCEPT", {
          proposalId: held.state.proposals[0].id,
        })
      ).error,
    ).toBeUndefined();
    const pin = (
      await post(teacher, {
        op: "replacement",
        assignment: 1,
        country: "France",
        deviceId: yukiId,
      })
    ).pin;
    expect(pin).toBeTruthy();
    expect(
      (await post(fresh, { op: "restore", code: pin })).error,
    ).toBeUndefined();
    expect((await state(fresh)).deviceId).toBe(yukiId);
    expect((await state(yuki)).error).toBeTruthy();
    expect((await post(yuki, { op: "restore", code: pin })).error).toBeTruthy();
    await command(teacher, "CLOSE");
    const back = {
      ...swap,
      assignment: 2,
      deviceId: yukiId,
      swapId: id,
      swapAssignment: 1,
    };
    expect((await post(teacher, back)).error).toMatch(/Pause/);
    await command(teacher, "PAUSE");
    expect((await post(teacher, back)).success).toBe(true);
    expect((await state(ken)).country).toBe("France");
  } finally {
    if (["PAUSED", "RUNNING"].includes((await state(teacher)).state?.phase))
      await command(teacher, "CLOSE");
    await post(teacher, { op: "delete" });
    await Promise.all(phones.map((d) => d.dispose()));
  }
});
