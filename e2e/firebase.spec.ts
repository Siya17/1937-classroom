import { expect, test } from "@playwright/test";
import { teacherAuth } from "../src/lib/db";
import { signInTeacher } from "./auth";
import { watchRoom } from "../src/lib/roomListener";

const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");
const headers = { Origin: origin };

test("only a Firebase account with the teacher claim can run a class", async ({
  request,
}) => {
  const auth = teacherAuth();
  const headers = { Origin: origin, "X-Forwarded-For": "192.0.2.43" };
  const email = crypto.randomUUID() + "@example.test";
  const password = crypto.randomUUID();
  const user = await auth.createUser({ email, password });
  const login = () =>
    request.post("/api/auth/sign-in/email", {
      headers,
      data: { email, password },
    });
  const me = async () =>
    (
      await request.post("/api/classroom", { headers, data: { op: "me" } })
    ).json();
  try {
    expect((await login()).status()).toBe(401);
    expect((await me()).teacher).toBeNull();
    await auth.setCustomUserClaims(user.uid, { teacher: true });
    expect((await login()).ok()).toBe(true);
    expect((await me()).teacher.email).toBe(email);
    const changed = await request.post("/api/auth/change-password", {
      headers,
      data: {
        currentPassword: password,
        newPassword: crypto.randomUUID(),
      },
    });
    expect(changed.ok()).toBe(true);
    expect((await me()).teacher.email).toBe(email);
    await request.post("/api/auth/sign-out", { headers, data: {} });
    expect((await me()).teacher).toBeNull();
  } finally {
    await auth.deleteUser(user.uid);
  }
});

test("only the version is readable directly, it updates on join and disappears on deletion", async ({
  request,
  playwright,
}) => {
  expect((await signInTeacher(request)).ok()).toBe(true);
  const call = async (data: object) =>
    (await request.post("/api/classroom", { headers, data })).json();
  const { room } = await call({ op: "create" });
  const { gameId } = await call({ op: "state", room });
  const documents =
    "http://" +
    process.env.FIRESTORE_EMULATOR_HOST +
    "/v1/projects/demo-classroom/databases/(default)/documents/";
  const student = await playwright.request.newContext({ baseURL: origin });
  const updates: (number | null)[] = [];
  const stop = watchRoom(gameId, (version) => updates.push(version));
  try {
    expect((await call({ op: "create", room })).error).toContain(
      "already in use",
    );
    expect((await student.get(documents + "rooms/" + room)).status()).toBe(403);
    expect((await student.get(documents + "roomVersions")).status()).toBe(403);
    const version = documents + "roomVersions/" + gameId;
    expect((await (await student.get(version)).json()).fields).toEqual({
      version: { integerValue: "0" },
    });
    expect(
      (
        await student.patch(version, {
          data: { fields: { version: { integerValue: "42" } } },
        })
      ).status(),
    ).toBe(403);
    await expect.poll(() => updates.at(-1)).toBe(0);
    await student.post("/api/classroom", {
      headers,
      data: { op: "enroll", name: "Student", country: "UK", room },
    });
    await expect.poll(() => updates.at(-1)).toBe(1);
    expect((await call({ op: "delete", room })).deleted).toBe(true);
    await expect.poll(() => updates.at(-1)).toBeNull();
  } finally {
    stop();
    await student.dispose();
  }
});
