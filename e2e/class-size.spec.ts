import { test, expect, type APIRequestContext } from "@playwright/test";
import { signInTeacher } from "./auth";
import { BUILD_RULES } from "../src/lib/rules";
import type { Country } from "../src/lib/classroom";
import { cursorOf } from "../src/lib/sync";
const baseURL = "http://localhost:3000";

for (const size of [16, 25]) {
  test(
    size +
      " devices keep one leader per team through handover, replay and round changes",
    async ({ request, playwright }) => {
      test.setTimeout(150000);
      expect((await signInTeacher(request)).ok()).toBe(true);
      async function post(client: APIRequestContext, data: object) {
        return (
          await client.post("/api/classroom", {
            data,
            headers: { Origin: baseURL },
          })
        ).json();
      }
      const { room } = await post(request, {
        op: "create",
        title: "Team rehearsal",
        automatic: true,
      });
      expect(room).toBeTruthy();
      const countries = [
        "France",
        "UK",
        "Germany",
        "China",
        "Japan",
        "USA",
        "Turkey",
        "USSR",
        "Poland",
      ].slice(0, size === 16 ? 8 : 9);
      const devices = await Promise.all(
        Array.from({ length: size }, () =>
          playwright.request.newContext({ baseURL }),
        ),
      );
      const state = (client: APIRequestContext) =>
        post(client, { op: "state", room });
      const command = (
        client: APIRequestContext,
        type: string,
        round: number,
        params: object = {},
        requestId = crypto.randomUUID(),
      ) =>
        post(client, {
          room,
          op: "command",
          command: { type, round, ...params },
          requestId,
        });
      const transfer = (client: APIRequestContext, deviceId: string) =>
        post(client, { room, op: "transfer", country: "France", deviceId });
      const [france, uk, other] = devices,
        teammate = devices[countries.length];
      try {
        const codes = await Promise.all(
          countries.map(
            async (country, i) =>
              (await post(devices[i], { room, country, op: "join" })).code,
          ),
        );
        expect(codes.every(Boolean)).toBeTruthy();
        await Promise.all(
          devices.slice(countries.length).map(async (d, i) => {
            const team = i % countries.length;
            expect(
              (
                await post(d, {
                  room,
                  op: "recover",
                  country: countries[team],
                  code: codes[team],
                })
              ).error,
            ).toBeUndefined();
          }),
        );
        const lobby = await state(request);
        expect(lobby.devices).toHaveLength(size);
        expect(
          lobby.devices.filter((d: { leader: boolean }) => d.leader),
        ).toHaveLength(countries.length);
        expect((await command(request, "START", 0)).state.round).toBe(1);
        const id = crypto.randomUUID(),
          proposal = { action: "TRADE", target: "UK" };
        const offer = await command(france, "PROPOSE", 1, proposal, id);
        const proposalId = offer.state.proposals[0].id;
        expect((await state(other)).state.proposals).toHaveLength(0);
        const second = await state(teammate);
        expect(
          second.devices.every(
            (d: { country: string }) => d.country === "France",
          ),
        ).toBe(true);
        expect((await transfer(teammate, second.deviceId)).error).toMatch(
          /leader/,
        );
        expect((await transfer(france, second.deviceId)).success).toBe(true);
        expect(
          (await post(teammate, { op: "state", room, since: cursorOf(second) }))
            .version,
        ).toBeGreaterThan(second.version);
        await post(france, {
          room,
          op: "recover",
          country: "France",
          code: codes[0],
        });
        expect((await state(france)).deviceId).toBe(offer.deviceId);
        const [old, current] = await Promise.all(
          [france, teammate].map((client) =>
            command(client, "ORDER", 1, { action: "SPECIAL" }),
          ),
        );
        expect(old.errorCode).toBe("LEADER_ONLY");
        expect(current.error).toBeUndefined();
        expect(
          (await command(france, "CANCEL", 1, { proposalId })).errorCode,
        ).toBe("LEADER_ONLY");
        expect((await transfer(request, offer.deviceId)).success).toBe(true);
        expect(
          (await command(teammate, "CANCEL", 1, { proposalId })).errorCode,
        ).toBe("LEADER_ONLY");
        expect(
          (await command(france, "CANCEL", 1, { proposalId })).error,
        ).toBeUndefined();
        expect(
          (await command(uk, "ACCEPT", 1, { proposalId })).error,
        ).toBeTruthy();
        const recap = await command(request, "CLOSE", 1);
        expect(recap.state.summaries).toHaveLength(1);
        if (size === 25) {
          const pause = await command(request, "PAUSE", 1);
          expect(pause.state.deadline).toBeNull();
          expect(
            (await command(request, "RESUME", 1)).state.deadline,
          ).toBeTruthy();
          await expect
            .poll(
              async () =>
                (
                  await post(france, {
                    room,
                    op: "state",
                    since: cursorOf(recap),
                  })
                ).state?.round,
              { timeout: 24000, intervals: [1000] },
            )
            .toBe(2);
        } else await command(request, "START", 1);
        const replay = await command(france, "PROPOSE", 1, proposal, id);
        expect(replay.state.round).toBe(2);
        expect(
          replay.state.proposals.filter(
            (p: { status: string }) => p.status === "PENDING",
          ),
        ).toHaveLength(0);
        for (let round = 2; round <= 9; round++) {
          const snapshot = await state(request);
          const responses = await Promise.all(
            countries.map((name, i) => {
              const c: Country = snapshot.state.countries.find(
                (c: Country) => c.name === name,
              );
              const action = Object.keys(BUILD_RULES)
                .filter(
                  (key) => c[BUILD_RULES[key].cost] >= BUILD_RULES[key].amount,
                )
                .sort(
                  (a, b) => c[BUILD_RULES[b].cost] - c[BUILD_RULES[a].cost],
                )[0];
              return command(devices[i], "ORDER", round, { action });
            }),
          );
          expect(responses.every((r) => !r.error)).toBe(true);
          expect(
            (await command(request, "CLOSE", round)).state.summaries,
          ).toHaveLength(round);
          if (round < 9)
            expect((await command(request, "START", round)).state.round).toBe(
              round + 1,
            );
        }
        const final = await Promise.all(devices.map(state));
        expect(
          final.every(
            (v) =>
              v.state.phase === "FINISHED" && v.state.summaries.length === 9,
          ),
        ).toBeTruthy();
        expect(
          (await post(request, { op: "rotate", country: "France", room })).code,
        ).toBeTruthy();
        expect((await state(france)).error).toBeTruthy();
        expect((await state(teammate)).error).toBeTruthy();
      } finally {
        const v = await state(request);
        if (["PAUSED", "RUNNING"].includes(v.state?.phase))
          await command(request, "CLOSE", v.state.round);
        await post(request, { room, op: "delete" });
        await Promise.all(devices.map((d) => d.dispose()));
      }
    },
  );
}
