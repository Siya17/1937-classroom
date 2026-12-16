import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { INITIAL_COUNTRIES } from "@/lib/gameEngine";
import { RuleError } from "@/lib/rules";
import { transact, rateLimited } from "@/lib/db";
import { currentTeacher } from "@/lib/auth";
import {
  createGame,
  deleteGame,
  listGames,
  moveSeat,
  readGame,
  roomRef,
  saveGame,
  type Game,
  type Seat,
  type Team,
} from "@/lib/rooms";
import {
  canDeleteGame,
  canJoin,
  stoppedBetweenRounds,
  effectivePhase,
  execute,
  initialState,
  settleClock,
  classroomPreset,
  redactFor,
  type State,
  type Command,
} from "@/lib/classroom";
import { slimFor } from "@/lib/sync";
import { forProjector, type RoomView } from "@/lib/view";
export const runtime = "nodejs";
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const code = () => randomBytes(9).toString("base64url").toUpperCase();
const requestSchema = z.object({
  op: z.enum([
    "enroll",
    "practice",
    "capacity",
    "move",
    "replacement",
    "restore",
    "me",
    "list",
    "create",
    "join",
    "recover",
    "transfer",
    "roster",
    "state",
    "command",
    "rotate",
    "revoke",
    "remove",
    "delete",
    "export",
  ]),
  room: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,20}$/)
    .optional(),
  title: z.string().trim().min(1).max(100).optional(),
  gameId: z.string().max(64).optional(),
  name: z.string().trim().min(1).max(60).optional(),
  country: z.enum(INITIAL_COUNTRIES.map((c) => c.name_en)).optional(),
  code: z.string().max(40).optional(),
  rounds: z.number().int().min(1).max(12).optional(),
  automatic: z.boolean().optional(),
  projection: z.boolean().optional(),
  assignment: z.number().int().nonnegative().optional(),
  swapId: z.string().uuid().optional(),
  swapAssignment: z.number().int().nonnegative().optional(),
  destination: z.string().max(50).optional(),
  capacity: z.number().int().min(3).max(25).optional(),
  seatKey: z.string().uuid().optional(),
  deviceId: z.string().uuid().optional(),
  duration: z.number().int().min(60).max(900).optional(),
  requestId: z.string().uuid().optional(),
  since: z
    .object({
      assignment: z.number().int().nonnegative().optional(),
      gameId: z.string().max(64),
      version: z.number().int().min(0),
      events: z.number().int().min(0),
      summaries: z.number().int().min(0),
    })
    .optional(),
  command: z
    .object({
      type: z.enum([
        "SYNC",
        "START",
        "CLOSE",
        "HOLD_AFTER_ROUND",
        "CANCEL_HOLD",
        "FINISH",
        "OPEN_JOINING",
        "CLOSE_JOINING",
        "PAUSE",
        "RESUME",
        "LOCK",
        "ADJUST",
        "ARCHIVE",
        "ORDER",
        "PROPOSE",
        "ACCEPT",
        "DECLINE",
        "CANCEL",
      ]),
      action: z.string().max(30).optional(),
      confirmNoGain: z.boolean().optional(),
      target: z.string().max(40).optional(),
      proposalId: z.string().max(100).optional(),
      resource: z.string().max(10).optional(),
      delta: z.number().int().min(-15).max(15).optional(),
      reason: z.string().trim().max(300).optional(),
      round: z.number().int().optional(),
    })
    .optional(),
});
const active = (seat: Seat) => seat.expiresAt > Date.now();

function findDevice(game: Game, token?: string) {
  if (!token) return;
  const tokenHash = hash(token);
  for (const team of game.teams) {
    const seat = team.sessions.find(
      (d) => d.tokenHash === tokenHash && active(d),
    );
    if (seat) return { team, seat };
  }
}

function roomView(
  game: Game,
  room: string,
  state: State,
  version: number,
  actor: string | null,
  isTeacher: boolean,
  deviceId?: string,
): RoomView {
  const seat = isTeacher
    ? undefined
    : game.teams
        .find((t) => t.country === actor)
        ?.sessions.find((d) => d.id === deviceId && active(d));
  if (!isTeacher && !seat)
    throw new Error("Assignment changed. Refreshing… / 配属を更新中です");
  return {
    assignment: seat?.assignment,
    room,
    gameId: game.id,
    title: game.title,
    state: redactFor(state, actor, isTeacher),
    version,
    serverNow: Date.now(),
    teacher: isTeacher,
    country: actor,
    deviceId: isTeacher ? undefined : deviceId,
    devices: game.teams
      .filter((t) => isTeacher || t.country === actor)
      .flatMap((t) =>
        t.sessions
          .filter((d) => active(d))
          .map((d) => ({
            country: t.country,
            id: d.id,
            nickname: d.nickname,
            practiceDone: d.practiceDone,
            assignment: d.assignment,
            leader: t.leaderSessionId === d.id,
          })),
      ),
    teams: game.teams.map((t) => ({
      country: t.country,
      name: t.name,
      capacity: t.capacity,
    })),
  };
}
export async function POST(req: NextRequest) {
  try {
    if (req.headers.get("origin") !== req.nextUrl.origin)
      return NextResponse.json(
        { error: "Invalid request origin" },
        { status: 403 },
      );
    const data = requestSchema.parse(await req.json());
    const present = data.projection ? forProjector : (view: RoomView) => view;
    const jar = await cookies();
    const login = await currentTeacher();
    const teacherId = login?.id;
    if (data.op === "me")
      return NextResponse.json({
        teacher: login ? { name: login.name, email: login.email } : null,
      });
    if (data.op === "list") {
      if (!teacherId)
        throw new Error("Teacher login required / 教員ログインが必要です");
      return NextResponse.json({ games: await listGames(teacherId) });
    }
    if (data.op === "create") {
      if (!teacherId)
        throw new Error("Teacher login required / 教員ログインが必要です");
      // A typed code that is taken is the teacher's to change; a generated one
      // can simply be redrawn.
      for (let attempt = 0; ; attempt++) {
        const room = data.room ?? randomBytes(4).toString("hex").toUpperCase();
        try {
          await createGame(
            room,
            teacherId,
            data.title ?? "Can 1937 Go Right?",
            data.automatic
              ? classroomPreset()
              : initialState(data.rounds, data.duration),
          );
          return NextResponse.json({ room });
        } catch (e) {
          // Firestore ALREADY_EXISTS. Only retry a randomly generated room code.
          if (!(e instanceof Error && "code" in e && e.code === 6)) throw e;
          if (data.room || attempt >= 4)
            throw new Error(
              "That room code is already in use. Choose another. / このルームコードは使用中です。別のコードを選んでください。",
            );
        }
      }
    }
    if (!data.room)
      throw new Error("Room code required / ルームコードを入力してください");
    const room = data.room;
    if (["join", "enroll", "restore", "recover", "roster"].includes(data.op)) {
      const roster = data.op === "roster";
      const rateKey = hash(
        (roster ? "roster:" : "join:") +
          req.headers.get("x-forwarded-for")?.split(",")[0] +
          ":" +
          room +
          ":" +
          (roster ? "" : data.country),
      );
      if (
        await rateLimited(
          rateKey,
          roster ? 600 : data.op === "enroll" ? 60 : 15,
        )
      )
        return NextResponse.json(
          {
            error:
              "Too many attempts. Wait one minute. / 試行回数が多すぎます。1分待ってください。",
          },
          { status: 429 },
        );
    }
    const token = jar.get("team_" + room)?.value;
    const ref = roomRef(room);
    if (data.op === "roster" || data.op === "state") {
      const game = readGame(await ref.get());
      const device = findDevice(game, token);
      if (data.op === "roster") {
        return NextResponse.json(
          {
            open: canJoin(game.state, Date.now()),
            existingOnly: game.state.phase !== "LOBBY",
            returning: !!device,
            seats: game.teams
              .filter((t) =>
                game.state.countries.some((c) => c.name === t.country),
              )
              .map((t) => ({
                country: t.country,
                count: t.sessions.filter(active).length,
                capacity: t.capacity,
              })),
            claimed: game.teams.map((t) => t.country),
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      }
      // Only an expired deadline needs a write. Re-read inside the transaction
      // in case a different device has already settled it.
      if (effectivePhase(game.state, Date.now()) === game.state.phase) {
        const isTeacher = game.teacherId === teacherId;
        if (!isTeacher && !device)
          throw new Error(
            "Join this room or sign in as its teacher / ルームに参加するか、教員としてログインしてください",
          );
        const view = roomView(
          game,
          room,
          game.state,
          game.version,
          isTeacher ? null : device!.team.country,
          isTeacher,
          device?.seat.id,
        );
        return NextResponse.json(slimFor(present(view), data.since), {
          headers: { "Cache-Control": "no-store" },
        });
      }
    }
    const result = await transact(ref.path, async (tx) => {
      const game = readGame(await tx.get(ref));
      if (data.gameId && data.gameId !== game.id)
        throw new Error(
          "Room has changed. Refresh first. / ルームが変わりました。再読み込みしてください。",
        );
      const original = game.state;
      const isTeacher = game.teacherId === teacherId;
      const membership = findDevice(game, token);
      const device = membership?.seat;
      const bump = () => saveGame(tx, room, game);
      const issue = (value: string, expiresAt: number) => ({
        room,
        setCookie: {
          name: "team_" + room,
          value,
          expires: new Date(expiresAt),
        },
      });
      const createTeam = (country: string, name = country, key = code()) => {
        const team: Team = {
          country,
          name,
          codeHash: hash(key),
          sessions: [],
          capacity: 3,
          leaderSessionId: null,
        };
        game.teams.push(team);
        return team;
      };
      if (["join", "recover", "enroll", "restore"].includes(data.op)) {
        if (membership) {
          if (data.op === "enroll" || data.country === membership.team.country)
            return { room };
          throw new Error(
            "Already assigned. Ask your teacher to move you. / 移動は先生に相談してください",
          );
        }
        if (data.op === "restore") {
          if (!data.code || original.phase === "ARCHIVED")
            throw new Error("Check with your teacher / 先生に確認してください");
          const pinHash = hash(data.code.trim());
          const student = game.teams
            .flatMap((t) => t.sessions)
            .find(
              (d) =>
                active(d) &&
                d.replacementHash === pinHash &&
                (d.replacementUntil ?? 0) > Date.now(),
            );
          if (!student)
            throw new Error(
              "Ask for a new recovery PIN / 再発行を依頼してください",
            );
          const token = randomBytes(32).toString("hex");
          student.tokenHash = hash(token);
          student.assignment++;
          student.replacementHash = null;
          student.replacementUntil = null;
          bump();
          return issue(token, student.expiresAt);
        }
        const enrolling = data.op === "enroll";
        const token =
          enrolling && data.seatKey
            ? hash(game.id + ":" + data.seatKey)
            : randomBytes(32).toString("hex");
        if (enrolling) {
          const existing = findDevice(game, token)?.seat;
          if (existing) return issue(token, existing.expiresAt);
          if (
            !data.name ||
            data.name.length > 24 ||
            /[\p{Cc}\p{Cf}]/u.test(data.name)
          )
            throw new Error(
              "Use a short nickname / 短い名前を入力してください",
            );
          if (
            game.teams.some((t) =>
              t.sessions.some(
                (d) =>
                  active(d) &&
                  d.nickname?.normalize("NFKC").toLowerCase() ===
                    data.name!.normalize("NFKC").toLowerCase(),
              ),
            )
          )
            throw new Error(
              "That nickname is in use. Add an initial. / 同じ名前があります。頭文字を加えてください",
            );
        }
        let team = game.teams.find((t) => t.country === data.country);
        let recoveryCode: string | undefined;
        if (data.op === "recover") {
          if (
            !team ||
            !data.code ||
            team.codeHash !== hash(data.code.trim().toUpperCase())
          )
            throw new Error("Incorrect team code / チームコードが違います");
          if (original.phase === "ARCHIVED")
            throw new Error("Game archived / このゲームはアーカイブ済みです");
        } else {
          if (
            !canJoin(original, Date.now()) ||
            (original.phase !== "LOBBY" && (!enrolling || !team))
          )
            throw new Error(
              "Room is closed to new teams / このルームは新規参加を締め切りました",
            );
          if (
            !data.country ||
            !original.countries.some((c) => c.name === data.country)
          )
            throw new Error("Invalid country / 国を選び直してください");
          if (!enrolling) {
            if (team) throw new Error("Country already claimed / 参加済みです");
            recoveryCode = code();
          }
          team ??= createTeam(
            data.country,
            enrolling ? data.country : data.name,
            recoveryCode,
          );
        }
        const members = team.sessions.filter(active);
        if (members.length >= team.capacity)
          throw new Error(
            "Full. Choose another country or ask the teacher. / 満員です。他の国を選ぶか先生に相談してください",
          );
        const expiresAt = Date.now() + 14 * 86400000;
        const joined: Seat = {
          id: randomUUID(),
          nickname: enrolling ? data.name! : null,
          tokenHash: hash(token),
          expiresAt,
          assignment: 0,
          practiceDone: false,
          replacementHash: null,
          replacementUntil: null,
        };
        team.sessions = [...members, joined];
        if (!members.some((m) => m.id === team.leaderSessionId))
          team.leaderSessionId = joined.id;
        bump();
        return { ...issue(token, expiresAt), code: recoveryCode };
      }
      if (["move", "capacity", "replacement"].includes(data.op)) {
        if (!isTeacher)
          throw new Error("Teacher access required / 教員権限が必要です");
        const source = game.teams.find((t) => t.country === data.country);
        if (!source)
          throw new Error("Check the roster / 名簿を確認してください");
        const members = source.sessions.filter(active);
        const student = members.find(
          (m) => m.id === data.deviceId && m.assignment === data.assignment,
        );
        if (data.op === "replacement" && student) {
          const pin = String(randomInt(10000000, 100000000));
          student.replacementHash = hash(pin);
          student.replacementUntil = Date.now() + 300000;
          bump();
          return { pin };
        }
        const lobby = original.phase === "LOBBY";
        const addingSeat =
          data.op === "capacity" &&
          (data.capacity ?? 0) > source.capacity &&
          ["RUNNING", "BETWEEN_ROUNDS"].includes(original.phase);
        if (
          !lobby &&
          original.phase !== "PAUSED" &&
          !stoppedBetweenRounds(original) &&
          !addingSeat
        )
          throw new Error("Pause first / 一時停止してください");
        if (data.op === "capacity") {
          if (!data.capacity || data.capacity < members.length)
            throw new Error("Move a student first / 先に移動してください");
          source.capacity = data.capacity;
        } else {
          const dest = data.destination;
          if (
            !student ||
            !dest ||
            dest === source.country ||
            !original.countries.some((c) => c.name === dest)
          )
            throw new Error("Check the roster / 名簿を確認してください");
          let target = game.teams.find((t) => t.country === dest);
          if (!target && lobby) target = createTeam(dest);
          if (!target)
            throw new Error("Check the destination / 移動先を確認してください");
          const others = target.sessions.filter(active);
          const swap = others.find(
            (m) => m.id === data.swapId && m.assignment === data.swapAssignment,
          );
          if (
            !swap &&
            (data.swapId ||
              (!lobby && members.length === 1) ||
              others.length >= target.capacity)
          )
            throw new Error(
              "Choose a student to swap / 交換する生徒を選んでください",
            );
          moveSeat(student, source, target);
          if (swap) moveSeat(swap, target, source);
          for (const team of [source, target]) {
            const remaining = team.sessions.filter(active);
            if (!remaining.length)
              game.teams = game.teams.filter((t) => t !== team);
            else if (!remaining.some((s) => s.id === team.leaderSessionId))
              team.leaderSessionId = remaining[0].id;
          }
        }
        bump();
        return { success: true };
      }
      const actor = isTeacher ? null : (membership?.team.country ?? null);
      const isLeader =
        !!actor &&
        game.teams.some(
          (t) => t.country === actor && t.leaderSessionId === device?.id,
        );
      if (
        !isTeacher &&
        actor &&
        ["command", "transfer", "practice"].includes(data.op) &&
        (data.assignment ?? 0) !== device?.assignment
      )
        throw new Error(
          "Assignment changed. Refresh before trying again. / 配属が変わりました。再読み込みしてください",
        );
      if (data.op === "practice" && device && actor) {
        if (original.phase === "LOBBY") {
          device.practiceDone = true;
          bump();
        }
        return { success: true };
      }
      if (data.op === "transfer") {
        const team = game.teams.find((t) => t.country === data.country);
        if (!team || (!isTeacher && (!isLeader || actor !== team.country)))
          throw new Error(
            "Only the leader or teacher can transfer control / リーダーまたは教員のみ交代できます",
          );
        if (!team.sessions.some((d) => d.id === data.deviceId && active(d)))
          throw new Error("Device unavailable / 端末が見つかりません");
        team.leaderSessionId = data.deviceId!;
        bump();
        return { success: true };
      }
      if (!isTeacher && !actor)
        throw new Error(
          "Join this room or sign in as its teacher / ルームに参加するか、教員としてログインしてください",
        );
      if (
        ["rotate", "revoke", "remove", "delete", "export"].includes(data.op)
      ) {
        if (!isTeacher)
          throw new Error("Teacher access required / 教員権限が必要です");
        if (data.op === "delete") {
          if (!canDeleteGame(original))
            throw new Error(
              "Pause or finish the game first / ゲームを一時停止または終了してください",
            );
          await deleteGame(tx, room, game);
          return { deleted: true };
        }
        if (data.op === "export")
          return {
            export: {
              title: game.title,
              room,
              state: original,
              teams: game.teams.map((t) => ({
                country: t.country,
                name: t.name,
              })),
            },
          };
        const team = game.teams.find((t) => t.country === data.country);
        if (!team) throw new Error("Team not found");
        if (data.op === "remove") {
          if (original.phase !== "LOBBY")
            throw new Error("Teams can only be removed before starting");
          game.teams = game.teams.filter((t) => t !== team);
        } else {
          team.sessions = [];
          team.leaderSessionId = null;
        }
        if (data.op === "rotate") {
          const next = code();
          team.codeHash = hash(next);
          bump();
          return { code: next };
        }
        bump();
        return { success: true };
      }
      const now = Date.now();
      const settled = settleClock(original, now, (sides) =>
        randomInt(1, sides + 1),
      );
      let state = settled;
      let changedMemo: boolean | undefined;
      const changed = () =>
        (changedMemo ??= JSON.stringify(state) !== JSON.stringify(original));
      let commandEvents: State["events"] = [];
      let error: string | undefined;
      let errorCode: string | undefined;
      let errorParams: Record<string, string | number> | undefined;
      if (data.op === "command") {
        if (!data.command || !data.requestId)
          throw new Error("Command and request ID required");
        if (data.command.type !== "SYNC" && data.command.round === undefined)
          throw new Error("Round number required");
        const actorKey = isTeacher ? "teacher:" + teacherId : actor!;
        const fingerprint = hash(JSON.stringify(data.command));
        const receipt = ref
          .collection("commands")
          .doc(hash(actorKey + ":" + data.requestId));
        const previous = (await tx.get(receipt)).data();
        if (previous) {
          if (previous.fingerprint !== fingerprint)
            throw new Error("Request ID already used for another command");
          if (changed()) saveGame(tx, room, { ...game, state });
          return {
            ...present(
              roomView(
                game,
                room,
                state,
                game.version + (changed() ? 1 : 0),
                actor,
                isTeacher,
                device?.id,
              ),
            ),
            ...JSON.parse(previous.result),
            ...(isTeacher && data.projection ? { events: [] } : {}),
            version: game.version + (changed() ? 1 : 0),
          };
        }
        try {
          if (!isTeacher && !isLeader && data.command.type !== "SYNC")
            throw new RuleError(
              "Only the team leader can submit / チームリーダーのみ実行できます",
              "LEADER_ONLY",
            );
          if (data.command.type === "START" && state.phase === "LOBBY")
            state = {
              ...state,
              countries: state.countries.filter((c) =>
                game.teams.some(
                  (t) => t.country === c.name && t.sessions.some(active),
                ),
              ),
            };
          state = execute(
            state,
            data.command as Command,
            actor,
            isTeacher,
            now,
            (sides) => randomInt(1, sides + 1),
          );
        } catch (e) {
          error = e instanceof Error ? e.message : "Command failed";
          if (e instanceof RuleError) {
            errorCode = e.code;
            errorParams = e.params;
          }
          state = settled;
        }
        commandEvents = redactFor(state, actor, isTeacher).events.filter(
          (e) => e.sequence > settled.events.length,
        );
        const response = {
          events: commandEvents,
          success: !error,
          ...(error ? { error, errorCode, errorParams } : {}),
          version: game.version + (changed() ? 1 : 0),
        };
        tx.create(receipt, { fingerprint, result: JSON.stringify(response) });
      }
      if (changed()) saveGame(tx, room, { ...game, state });
      const view = present(
        roomView(
          game,
          room,
          state,
          game.version + (changed() ? 1 : 0),
          actor,
          isTeacher,
          device?.id,
        ),
      );
      return {
        // a poll that settled an expired round is still answered with a delta
        ...(data.op === "state" ? slimFor(view, data.since) : view),
        ...(data.op === "command"
          ? { events: isTeacher && data.projection ? [] : commandEvents }
          : {}),
        ...(error ? { error, errorCode, errorParams } : {}),
      };
    });
    if (
      result &&
      typeof result === "object" &&
      "setCookie" in result &&
      result.setCookie
    ) {
      const c = result.setCookie as {
        name: string;
        value: string;
        expires: Date;
      };
      jar.set(c.name, c.value, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        expires: c.expires,
        path: "/",
      });
      return NextResponse.json({
        room,
        code: "code" in result ? result.code : undefined,
      });
    }
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    const expected = e instanceof Error && e.name === "Error" && !("code" in e);
    const error = expected
      ? e.message
      : e instanceof z.ZodError
        ? "Invalid request fields / 入力を確認してください"
        : "Service temporarily unavailable / 一時的に利用できません";
    console.error("classroom_request_failed", {
      id: randomBytes(8).toString("hex"),
      kind: e instanceof Error ? e.name : "unknown",
    });
    return NextResponse.json(
      { error },
      { status: expected || e instanceof z.ZodError ? 400 : 503 },
    );
  }
}
