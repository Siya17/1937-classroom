import { test, expect, type APIRequestContext } from "@playwright/test";
import { Client } from "pg";
import { cursorOf, mergeReply, type Reply } from "../src/lib/sync";
import type { RoomView } from "../src/lib/view";

const origin = "http://localhost:3000";

test("polls send only what changed, protect access, and settle expired rounds", async ({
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
    title: "Polling rehearsal",
    rounds: 2,
    duration: 60,
  });
  const newClient = () => playwright.request.newContext({ baseURL: origin });
  const germany = await newClient(),
    france = await newClient(),
    latecomer = await newClient(),
    outsider = await newClient();
  const poll = async (client: APIRequestContext, held?: RoomView) =>
    (await call(client, {
      op: "state",
      room,
      ...(held ? { since: cursorOf(held) } : {}),
    })) as Reply & { error?: string };
  const view = (reply: Reply) => reply as RoomView;
  const command = (client: APIRequestContext, cmd: object) =>
    call(client, {
      op: "command",
      room,
      requestId: crypto.randomUUID(),
      command: cmd,
    });
  const join = (client: APIRequestContext, country: string) =>
    call(client, { op: "join", room, country, name: country });
  // Backdates the open round's deadline, as if its time had run out.
  const expireRound = async () => {
    const db = new Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    await db.query(
      `UPDATE "Game" SET state = jsonb_set(state, '{deadline}', to_jsonb($1::bigint)) WHERE "roomCode" = $2`,
      [Date.now() - 5000, room],
    );
    await db.end();
  };

  try {
    expect((await join(germany, "Germany")).error).toBeUndefined();
    expect((await join(france, "France")).error).toBeUndefined();

    // Nothing changed: a tiny reply instead of the game.
    const lobby = view(await poll(germany));
    expect(lobby.state.phase).toBe("LOBBY");
    expect(await poll(germany, lobby)).toEqual({
      unchanged: true,
      version: lobby.version,
      serverNow: expect.any(Number),
    });

    // A team joining changes what viewers see, so it must invalidate a cursor.
    const teacherBefore = view(await poll(request));
    expect(teacherBefore.teams.map((t) => t.country).sort()).toEqual([
      "France",
      "Germany",
    ]);
    expect((await join(latecomer, "UK")).error).toBeUndefined();
    const teacherAfter = await poll(request, teacherBefore);
    expect("unchanged" in teacherAfter).toBe(false);
    expect(
      view(teacherAfter)
        .teams.map((t) => t.country)
        .sort(),
    ).toEqual(["France", "Germany", "UK"]);

    // Access is checked before the shortcut: an outsider cannot use a cursor.
    const refused = await poll(outsider, lobby);
    expect(refused.error).toBeTruthy();
    expect("unchanged" in refused).toBe(false);

    // Starting the round arrives as a delta that still adds up to the full log.
    expect((await command(request, { type: "START", round: 0 })).error).toBe(
      undefined,
    );
    const started = await poll(germany, lobby);
    expect("delta" in started).toBe(true);
    const startedView = view(started);
    expect(startedView.state.phase).toBe("RUNNING");
    expect(startedView.state.events.length).toBeGreaterThan(0);
    expect(startedView.delta!.events).toBe(startedView.state.events.length);

    // A command reply carries the whole room, so the browser needs no refetch.
    const before = view(await poll(germany));
    const order = await command(germany, {
      type: "ORDER",
      action: "BUILD_MIL",
      round: 1,
    });
    expect(order.error).toBeUndefined();
    expect(order.events.length).toBeGreaterThan(0);
    expect(order.state.events.length).toBe(
      before.state.events.length + order.events.length,
    );
    expect(order.version).toBe(before.version + 1);
    // ...and so does a rejected one.
    const rejected = await command(germany, {
      type: "ORDER",
      action: "BUILD_MIL",
      round: 99,
    });
    expect(rejected.errorCode).toBe("STALE_ROUND");
    expect(rejected.state.phase).toBe("RUNNING");

    // An expired round is settled by whichever poll arrives first, and the
    // reply to a client with a cursor is still just a delta.
    const open = view(await poll(france));
    await expireRound();
    const settled = await poll(france, open);
    expect(view(settled).state.phase).toBe("BETWEEN_ROUNDS");
    expect(view(settled).delta!.summaries).toBe(1);
    expect(view(settled).version).toBeGreaterThan(open.version);
    const merged = mergeReply(open, settled);
    expect(merged.kind).toBe("view");
    if (merged.kind !== "view") return;
    expect(merged.view.state.summaries).toHaveLength(1);
    // ...exactly once: the next poll finds nothing new.
    expect(await poll(france, merged.view)).toEqual({
      unchanged: true,
      version: merged.view.version,
      serverNow: expect.any(Number),
    });

    // Finish the second round the same way so the rehearsal room can be deleted.
    await command(request, { type: "START", round: 1 });
    await expireRound();
    const final = view(await poll(germany));
    expect(final.state.phase).toBe("FINISHED");
    expect(final.state.summaries).toHaveLength(2);
  } finally {
    await Promise.all(
      [germany, france, latecomer, outsider].map((c) => c.dispose()),
    );
    await call(request, { op: "delete", room });
  }
});
