import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { z } from "zod";
import { INITIAL_COUNTRIES } from "@/lib/gameEngine";
import { RuleError } from "@/lib/rules";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import {
  effectivePhase,
  execute,
  initialState,
  settleClock,
  classroomPreset,
  upgradeState,
  redactFor,
  type State,
  type Command,
} from "@/lib/classroom";
import { slimFor, unchangedReply } from "@/lib/sync";
import { forProjector, type RoomView } from "@/lib/view";
import type { Prisma } from "@/generated/classroom/client";
export const runtime = "nodejs";
const json = (v: unknown) =>
  JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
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
/** True for a database unique-constraint violation (Prisma P2002 / Postgres 23505). */
function isUniqueViolation(e: unknown) {
  const err = e as {
    code?: string;
    cause?: { originalCode?: string };
    meta?: { driverAdapterError?: { cause?: { originalCode?: string } } };
  } | null;
  return (
    err?.code === "P2002" ||
    err?.cause?.originalCode === "23505" ||
    err?.meta?.driverAdapterError?.cause?.originalCode === "23505"
  );
}
type Tx = Prisma.TransactionClient;
/**
 * The few fields a poll needs to decide whether anything changed, read without
 * transferring the (large) game state itself.
 */
async function peek(room: string) {
  const rows = await db.$queryRaw<
    {
      id: string;
      version: number;
      teacherId: string;
      phase: State["phase"];
      deadline: string | null;
      round: string;
      totalRounds: string;
      locked: string | null;
    }[]
  >`SELECT id, version, "teacherId",
           state->>'phase' AS phase,
           state->>'locked' AS locked,
           state->>'deadline' AS deadline,
           state->>'round' AS round,
           state->>'totalRounds' AS "totalRounds"
    FROM "Game" WHERE "roomCode" = ${room}`;
  const row = rows[0];
  return row
    ? {
        id: row.id,
        version: row.version,
        teacherId: row.teacherId,
        phase: row.phase,
        deadline: row.deadline === null ? null : Number(row.deadline),
        round: Number(row.round),
        totalRounds: Number(row.totalRounds),
        locked: row.locked === "true",
      }
    : null;
}
/** The device session behind a team cookie, if any (works on `db` or a transaction). */
async function findDevice(client: Pick<Tx, "deviceSession">, token?: string) {
  if (!token) return null;
  return client.deviceSession.findUnique({
    where: { tokenHash: hash(token) },
    select: {
      id: true,
      assignment: true,
      expiresAt: true,
      team: { select: { country: true, gameId: true } },
    },
  });
}
/** The country a device may act as in this game, or null. */
function activeTeam(
  device: Awaited<ReturnType<typeof findDevice>>,
  gameId: string,
) {
  return device &&
    device.expiresAt.getTime() > Date.now() &&
    device.team.gameId === gameId
    ? device.team.country
    : null;
}
const activeSessions = {
  select: {
    id: true,
    expiresAt: true,
    nickname: true,
    practiceDone: true,
    assignment: true,
  },
};
const teamFields = {
  country: true,
  name: true,
  capacity: true,
  leaderSessionId: true,
  sessions: activeSessions,
} as const;
/** The complete view of a room for one viewer, before any trimming. */
function roomView(
  game: {
    id: string;
    title: string;
    teams: {
      country: string;
      name: string;
      leaderSessionId: string | null;
      capacity: number;
      sessions: {
        id: string;
        expiresAt: Date;
        nickname: string | null;
        practiceDone: boolean;
        assignment: number;
      }[];
    }[];
  },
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
        ?.sessions.find(
          (d) => d.id === deviceId && d.expiresAt.getTime() > Date.now(),
        );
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
          .filter((d) => d.expiresAt.getTime() > Date.now())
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
async function save(tx: Tx, id: string, previous: State, s: State) {
  await tx.game.update({
    where: { id },
    data: { state: json(s), version: { increment: 1 } },
  });
  for (const event of s.events.slice(previous.events.length))
    await tx.gameEvent.create({
      data: {
        gameId: id,
        sequence: event.sequence,
        round: event.round,
        createdAt: new Date(event.at),
        category: event.category,
        message: json(event),
      },
    });
  for (const summary of s.summaries.slice(previous.summaries.length))
    await tx.round.create({
      data: { gameId: id, number: summary.round, summary: json(summary) },
    });
  await tx.alliance.deleteMany({ where: { gameId: id } });
  if (s.alliances.length)
    await tx.alliance.createMany({
      data: s.alliances.map(([countryA, countryB]) => ({
        gameId: id,
        countryA,
        countryB,
      })),
    });
  for (const p of s.proposals.filter(
    (p) =>
      !previous.proposals.some(
        (old) => old.id === p.id && old.status === p.status,
      ),
  ))
    await tx.proposal.upsert({
      where: { id: id + p.id },
      create: {
        id: id + p.id,
        gameId: id,
        sender: p.from,
        recipient: p.to,
        kind: p.kind,
        round: p.round,
        status: p.status,
      },
      update: { status: p.status },
    });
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
    const login = await auth.api.getSession({ headers: req.headers });
    const teacherId = login?.user.id;
    if (data.op === "me")
      return NextResponse.json({
        teacher: login
          ? { name: login.user.name, email: login.user.email }
          : null,
      });
    if (data.op === "list") {
      if (!teacherId)
        throw new Error("Teacher login required / 教員ログインが必要です");
      const games = await db.game.findMany({
        where: { teacherId },
        orderBy: { createdAt: "desc" },
        select: { roomCode: true, title: true, state: true },
      });
      return NextResponse.json({
        games: games.map((g) => ({
          room: g.roomCode,
          title: g.title,
          phase: effectivePhase(g.state as unknown as State, Date.now()),
        })),
      });
    }
    if (data.op === "create") {
      if (!teacherId)
        throw new Error("Teacher login required / 教員ログインが必要です");
      // A typed code that is taken is the teacher's to change; a generated one
      // can simply be redrawn.
      for (let attempt = 0; ; attempt++) {
        const room = data.room ?? randomBytes(4).toString("hex").toUpperCase();
        try {
          await db.game.create({
            data: {
              roomCode: room,
              title: data.title ?? "Can 1937 Go Right?",
              teacherId,
              state: json(
                data.automatic
                  ? classroomPreset()
                  : initialState(data.rounds, data.duration),
              ),
            },
          });
          return NextResponse.json({ room });
        } catch (e) {
          if (!isUniqueViolation(e)) throw e;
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
      const bucket = Math.floor(Date.now() / 60000);
      const key = rateKey + ":" + bucket;
      const attempts = await db.rateLimit.upsert({
        where: { key },
        create: { id: key, key, count: 1, lastRequest: BigInt(Date.now()) },
        update: { count: { increment: 1 } },
      });
      if (attempts.count > (roster ? 600 : data.op === "enroll" ? 60 : 15))
        return NextResponse.json(
          {
            error:
              "Too many attempts. Wait one minute. / 試行回数が多すぎます。1分待ってください。",
          },
          { status: 429 },
        );
    }
    if (data.op === "roster") {
      // Which countries are taken and whether joining is open, so the join form
      // can say so before anyone submits. Only country names are returned,
      // never team names or codes.
      const [head, teams, current] = await Promise.all([
        peek(room),
        db.team.findMany({
          where: { game: { roomCode: room } },
          select: {
            country: true,
            capacity: true,
            _count: {
              select: {
                sessions: { where: { expiresAt: { gt: new Date() } } },
              },
            },
          },
        }),
        findDevice(db, jar.get("team_" + room)?.value),
      ]);
      if (!head) throw new Error("Room not found / ルームが見つかりません");
      return NextResponse.json(
        {
          open: head.phase === "LOBBY" && !head.locked,
          returning: !!activeTeam(current, head.id),
          seats: teams.map((t) => ({
            country: t.country,
            count: t._count.sessions,
            capacity: t.capacity,
          })),
          claimed: teams.map((t) => t.country),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (data.op === "state") {
      // Reading never needs the row lock, so polls do not queue behind each
      // other or behind commands. Only a round whose deadline has passed must
      // be settled (a write), and that falls through to the locked path below.
      const [head, device] = await Promise.all([
        peek(room),
        findDevice(db, jar.get("team_" + room)?.value),
      ]);
      if (!head) throw new Error("Room not found / ルームが見つかりません");
      if (effectivePhase(head, Date.now()) === head.phase) {
        const isTeacher = head.teacherId === teacherId;
        const actor = isTeacher ? null : activeTeam(device, head.id);
        if (!isTeacher && !actor)
          throw new Error(
            "Join this room or sign in as its teacher / ルームに参加するか、教員としてログインしてください",
          );
        // Most polls find nothing new. Answer those from the peek alone, so the
        // whole game state is never read from the database for them.
        if (
          data.since?.gameId === head.id &&
          data.since.version === head.version &&
          data.since.assignment === (isTeacher ? undefined : device?.assignment)
        )
          return NextResponse.json(unchangedReply(head.version, Date.now()), {
            headers: { "Cache-Control": "no-store" },
          });
        const game = await db.game.findUnique({
          where: { id: head.id },
          select: {
            id: true,
            title: true,
            version: true,
            state: true,
            teams: { select: teamFields },
          },
        });
        if (!game) throw new Error("Room not found / ルームが見つかりません");
        // Saved games from before Rules v3 gain the new fields as they are read.
        const current = upgradeState(game.state as unknown as State);
        return NextResponse.json(
          slimFor(
            present(
              roomView(
                game,
                room,
                current,
                game.version,
                actor,
                isTeacher,
                device?.id,
              ),
            ),
            data.since,
          ),
          { headers: { "Cache-Control": "no-store" } },
        );
      }
    }
    const result = await db.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM "Game" WHERE "roomCode" = ${room} FOR UPDATE`;
        if (!rows.length)
          throw new Error("Room not found / ルームが見つかりません");
        const game = await tx.game.findUniqueOrThrow({
          where: { id: rows[0].id },
          include: { teams: { include: { sessions: activeSessions } } },
        });
        const original = game.state as unknown as State;
        const isTeacher = game.teacherId === teacherId;
        const device = await findDevice(tx, jar.get("team_" + room)?.value);
        const active = (d: { expiresAt: Date }) =>
          d.expiresAt.getTime() > Date.now();
        const bump = () =>
          tx.game.update({
            where: { id: game.id },
            data: { version: { increment: 1 } },
          });
        const issue = (token: string, expires: Date) => ({
          room,
          setCookie: { name: "team_" + room, value: token, expires },
        });
        const createTeam = (country: string, name = country, key = code()) =>
          tx.team.create({
            include: { sessions: activeSessions },
            data: { gameId: game.id, country, name, codeHash: hash(key) },
          });
        if (["join", "recover", "enroll", "restore"].includes(data.op)) {
          if (activeTeam(device, game.id)) {
            if (data.op === "enroll" || data.country === device?.team.country)
              return { room };
            throw new Error(
              "Already assigned. Ask your teacher to move you. / 移動は先生に相談してください",
            );
          }
          if (data.op === "restore") {
            if (!data.code || original.phase === "ARCHIVED")
              throw new Error(
                "Check with your teacher / 先生に確認してください",
              );
            const student = await tx.deviceSession.findFirst({
              where: {
                team: { gameId: game.id },
                replacementHash: hash(data.code.trim()),
                replacementUntil: { gt: new Date() },
                expiresAt: { gt: new Date() },
              },
            });
            if (!student)
              throw new Error(
                "Ask for a new recovery PIN / 再発行を依頼してください",
              );
            const token = randomBytes(32).toString("hex");
            await tx.deviceSession.update({
              where: { id: student.id },
              data: {
                tokenHash: hash(token),
                assignment: { increment: 1 },
                replacementHash: null,
                replacementUntil: null,
              },
            });
            await bump();
            return issue(token, student.expiresAt);
          }
          const enrolling = data.op === "enroll";
          const token =
            enrolling && data.seatKey
              ? hash(game.id + ":" + data.seatKey)
              : randomBytes(32).toString("hex");
          if (enrolling) {
            const existing = await findDevice(tx, token);
            if (existing && activeTeam(existing, game.id))
              return issue(token, existing.expiresAt);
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
            if (original.locked || original.phase !== "LOBBY")
              throw new Error(
                "Room is closed to new teams / このルームは新規参加を締め切りました",
              );
            if (
              !data.country ||
              !original.countries.some((c) => c.name === data.country)
            )
              throw new Error("Invalid country / 国を選び直してください");
            if (!enrolling) {
              if (team)
                throw new Error("Country already claimed / 参加済みです");
              recoveryCode = code();
            }
            team ??= await createTeam(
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
          const expiresAt = new Date(Date.now() + 14 * 86400000);
          const joined = await tx.deviceSession.create({
            data: {
              teamId: team.id,
              nickname: enrolling ? data.name : null,
              tokenHash: hash(token),
              expiresAt,
            },
          });
          if (!members.some((m) => m.id === team.leaderSessionId))
            await tx.team.update({
              where: { id: team.id },
              data: { leaderSessionId: joined.id },
            });
          await bump();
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
            await tx.deviceSession.update({
              where: { id: student.id },
              data: {
                replacementHash: hash(pin),
                replacementUntil: new Date(Date.now() + 300000),
              },
            });
            return { pin };
          }
          const lobby = original.phase === "LOBBY";
          if (
            !lobby &&
            original.phase !== "PAUSED" &&
            !(original.phase === "BETWEEN_ROUNDS" && original.deadline === null)
          )
            throw new Error("Pause first / 一時停止してください");
          if (data.op === "capacity") {
            if (!data.capacity || data.capacity < members.length)
              throw new Error("Move a student first / 先に移動してください");
            await tx.team.update({
              where: { id: source.id },
              data: { capacity: data.capacity },
            });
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
            if (!target && lobby) target = await createTeam(dest);
            if (!target)
              throw new Error(
                "Check the destination / 移動先を確認してください",
              );
            const others = target.sessions.filter(active);
            const swap = others.find(
              (m) =>
                m.id === data.swapId && m.assignment === data.swapAssignment,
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
            const move = (id: string, teamId: string) =>
              tx.deviceSession.update({
                where: { id },
                data: {
                  teamId,
                  assignment: { increment: 1 },
                  practiceDone: false,
                  replacementHash: null,
                  replacementUntil: null,
                },
              });
            await move(student.id, target.id);
            if (swap) await move(swap.id, source.id);
            const updateLeader = async (
              team: typeof source,
              removed?: string,
              added?: string,
            ) => {
              const staying = team.sessions.filter(
                (d) => active(d) && d.id !== removed,
              );
              const leaderSessionId =
                staying.find((m) => m.id === team.leaderSessionId)?.id ??
                staying[0]?.id ??
                added;
              if (!leaderSessionId)
                await tx.team.delete({ where: { id: team.id } });
              else
                await tx.team.update({
                  where: { id: team.id },
                  data: { leaderSessionId },
                });
            };
            await updateLeader(source, student.id, swap?.id);
            await updateLeader(target, swap?.id, student.id);
          }
          await bump();
          return { success: true };
        }
        const actor = isTeacher ? null : activeTeam(device, game.id);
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
            await tx.deviceSession.update({
              where: { id: device.id },
              data: { practiceDone: true },
            });
            await bump();
          }
          return { success: true };
        }
        if (data.op === "transfer") {
          const team = game.teams.find((t) => t.country === data.country);
          if (!team || (!isTeacher && (!isLeader || actor !== team.country)))
            throw new Error(
              "Only the leader or teacher can transfer control / リーダーまたは教員のみ交代できます",
            );
          if (
            !team.sessions.some(
              (d) =>
                d.id === data.deviceId && d.expiresAt.getTime() > Date.now(),
            )
          )
            throw new Error("Device unavailable / 端末が見つかりません");
          await tx.team.update({
            where: { id: team.id },
            data: { leaderSessionId: data.deviceId },
          });
          await tx.game.update({
            where: { id: game.id },
            data: { version: { increment: 1 } },
          });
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
            if (!["FINISHED", "ARCHIVED", "LOBBY"].includes(original.phase))
              throw new Error("Finish the game first");
            await tx.game.delete({ where: { id: game.id } });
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
            await tx.team.delete({ where: { id: team.id } });
            await tx.game.update({
              where: { id: game.id },
              data: { version: { increment: 1 } },
            });
            return { success: true };
          }
          await tx.deviceSession.deleteMany({ where: { teamId: team.id } });
          await tx.team.update({
            where: { id: team.id },
            data: { leaderSessionId: null },
          });
          await tx.game.update({
            where: { id: game.id },
            data: { version: { increment: 1 } },
          });
          if (data.op === "rotate") {
            const next = code();
            await tx.team.update({
              where: { id: team.id },
              data: { codeHash: hash(next) },
            });
            return { code: next };
          }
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
          const previous = await tx.processedCommand.findUnique({
            where: {
              gameId_actor_requestId: {
                gameId: game.id,
                actor: actorKey,
                requestId: data.requestId,
              },
            },
          });
          if (previous) {
            if (previous.fingerprint !== fingerprint)
              throw new Error("Request ID already used for another command");
            if (changed()) await save(tx, game.id, original, state);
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
              ...(previous.result as object),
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
          await tx.processedCommand.create({
            data: {
              gameId: game.id,
              actor: actorKey,
              requestId: data.requestId,
              fingerprint,
              result: json(response),
            },
          });
        }
        if (changed()) await save(tx, game.id, original, state);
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
      },
      { timeout: 15000, maxWait: 10000 },
    );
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
    const expected = e instanceof Error && e.name === "Error";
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
