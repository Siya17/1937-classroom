"use client";
import { useEffect, useState } from "react";
import { INITIAL_COUNTRIES } from "@/lib/gameEngine";
import Link from "next/link";
import { useLanguage } from "@/lib/preferences";
import { useRouter } from "next/navigation";
import MissionIntro from "@/components/classroom/MissionIntro";
import PracticeTutorial from "@/components/classroom/PracticeTutorial";
import {
  countryName,
  copy,
  friendlyError,
  goals,
  localizeError,
  text,
  type Lang,
} from "@/lib/presentation";
import { PHASE_NAMES } from "@/lib/classroom";
import { BLOCS } from "@/lib/board";
import { api, ServerError } from "@/lib/client";
const entryErrors = {
  "Room is closed to new teams": copy(
    "Joining is closed. Rejoin with your team code if you already have a country.",
    "新規参加の受付は終了しました。参加済みの場合はチームコードで再参加してください。",
  ),
  "Country already claimed. Use its team rejoin code.": copy(
    "That country already has a team. Choose another country or use its rejoin code.",
    "その国にはすでにチームがあります。別の国を選ぶか、再参加コードを使ってください。",
  ),
  "Incorrect team code": copy(
    "The team rejoin code is incorrect.",
    "チームの再参加コードが正しくありません。",
  ),
  "Invalid country": copy(
    "Choose a country from the list.",
    "一覧から国を選んでください。",
  ),
  "Room not found / ルームが見つかりません": copy(
    "Room not found. Check the room code.",
    "ルームが見つかりません。ルームコードを確認してください。",
  ),
  "Game archived": copy(
    "This game has been archived.",
    "このゲームはアーカイブ済みです。",
  ),
  "Too many attempts. Wait one minute.": copy(
    "Too many attempts. Wait one minute.",
    "試行回数が多すぎます。1分待ってください。",
  ),
};
type Saved = { room: string; title: string; phase: string };
type Roster = { room: string; open: boolean; claimed: string[] };
const ROOM_CODE = /^[A-Z0-9-]{3,20}$/;
export default function Home() {
  const router = useRouter();
  const [teacher, setTeacher] = useState(false),
    [automatic, setAutomatic] = useState(true),
    [games, setGames] = useState<Saved[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [recovery, setRecovery] = useState<{ room: string; code: string } | null>(
      null,
    ),
    [lang, setLang] = useLanguage(),
    [roomLink, setRoomLink] = useState(false),
    [practice, setPractice] = useState(false),
    [joinRoom, setJoinRoom] = useState(""),
    [country, setCountry] = useState(INITIAL_COUNTRIES[0].name_en),
    [roster, setRoster] = useState<Roster | null>(null),
    [rosterTick, setRosterTick] = useState(0),
    [copied, setCopied] = useState<"" | "ok" | "failed">("");
  const L = (en: string, ja: string) =>
    lang === "en" ? en : lang === "ja" ? ja : `${en} / ${ja}`;
  async function load() {
    const me = await api<{ teacher: unknown }>({ op: "me" });
    setTeacher(!!me.teacher);
    if (me.teacher)
      setGames((await api<{ games: Saved[] }>({ op: "list" })).games);
  }
  useEffect(() => {
    const room = new URLSearchParams(location.search).get("room");
    if (room)
      void Promise.resolve().then(() => {
        setJoinRoom(room);
        setRoomLink(true);
      });
    api<{ teacher: unknown }>({ op: "me" })
      .then(async (me) => {
        setTeacher(!!me.teacher);
        if (me.teacher)
          setGames((await api<{ games: Saved[] }>({ op: "list" })).games);
      })
      .catch(() => {});
  }, []);
  // Ask which countries are already taken once the room code looks complete,
  // so students see it before they submit rather than after.
  const roomKey = joinRoom.trim().toUpperCase();
  const roomValid = ROOM_CODE.test(roomKey);
  useEffect(() => {
    if (!roomValid) return;
    let live = true;
    const timer = setTimeout(() => {
      api<Omit<Roster, "room">>({ op: "roster", room: roomKey })
        .then((r) => live && setRoster({ room: roomKey, ...r }))
        .catch(() => live && setRoster(null));
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [roomKey, roomValid, rosterTick]);
  // Derived at render: a roster only counts for the room it was fetched for.
  const current = roomValid && roster?.room === roomKey ? roster : null;
  const claimed = current?.claimed ?? [];
  const free = INITIAL_COUNTRIES.find((c) => !claimed.includes(c.name_en));
  const chosen = claimed.includes(country) && free ? free.name_en : country;
  const closed = current ? !current.open : false;
  // One line on the chosen country, so teams know what they are signing up for.
  const preview = INITIAL_COUNTRIES.find((c) => c.name_en === chosen)!,
    previewBloc = BLOCS.find((b) => b.ideology === preview.ideology)!;
  const full = current ? !free : false;
  async function copyCode(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  }
  async function submit(event: React.FormEvent<HTMLFormElement>, op: string) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(event.currentTarget);
    const values = Object.fromEntries(f);
    try {
      if (op === "login") {
        const response = await fetch("/api/auth/sign-in/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        });
        if (!response.ok) {
          setError(
            L(
              "Incorrect email or password.",
              "メールアドレスまたはパスワードが正しくありません。",
            ),
          );
          return;
        }
        await load();
      } else {
        const result = await api<{ room: string; code?: string }>({
          op,
          ...values,
          ...(op === "create" && !values.room ? { room: undefined } : {}),
          ...(op === "create"
            ? {
                automatic,
                rounds: Number(values.rounds),
                duration: Number(values.duration),
              }
            : {}),
        });
        if (result.code) setRecovery({ room: result.room, code: result.code });
        else router.push("/dashboard/" + result.room);
      }
    } catch (e) {
      // The room may have changed while the form was open; show who is free now.
      if (op === "join") setRosterTick((t) => t + 1);
      // Server messages are written "English / 日本語"; match either form.
      const localized =
        e instanceof ServerError
          ? (entryErrors[e.message as keyof typeof entryErrors] ??
            entryErrors[
              localizeError(e.message, "en") as keyof typeof entryErrors
            ])
          : undefined;
      setError(
        localized
          ? text(lang, localized)
          : e instanceof ServerError && e.message.includes(" / ")
            ? localizeError(e.message, lang)
            : friendlyError(e, lang),
      );
    } finally {
      setBusy(false);
    }
  }
  const joinForm = (
    <section className="card" id="join-classroom">
      <h2>{L("Join a classroom", "授業に参加")}</h2>
      <button
        type="button"
        className="team-entry"
        onClick={() => {
          const rejoin = document.getElementById(
            "join-team",
          ) as HTMLDetailsElement;
          rejoin.open = true;
          rejoin
            .querySelector<HTMLElement>(joinRoom ? "select" : "input")
            ?.focus({ preventScroll: true });
          rejoin.scrollIntoView({ block: "start" });
        }}
      >
        {L("Have a team code? Join your team", "チームコードで参加")} →
      </button>
      <form onSubmit={(e) => submit(e, "join")}>
        <p className="eyebrow">
          {L("New team · Leader only", "新規チーム・リーダーのみ")}
        </p>
        <label>
          {L("Room code", "ルームコード")}
          <input
            name="room"
            value={joinRoom}
            onChange={(e) => setJoinRoom(e.target.value)}
            required
            minLength={3}
            maxLength={20}
            placeholder="HIST101"
            autoCapitalize="characters"
          />
        </label>
        <label>
          {L("Team name", "チーム名")}
          <input name="name" required maxLength={60} />
        </label>
        <label>
          {L("Country", "担当国")}
          <select
            name="country"
            value={chosen}
            onChange={(e) => setCountry(e.target.value)}
          >
            {INITIAL_COUNTRIES.map((c) => {
              const taken = claimed.includes(c.name_en);
              return (
                <option key={c.name_en} value={c.name_en} disabled={taken}>
                  {countryName(c.name_en, lang)}
                  {taken ? ` — ${L("Taken", "参加済み")}` : ""}
                </option>
              );
            })}
          </select>
        </label>
        <p className="country-preview" aria-live="polite">
          <span aria-hidden="true">{preview.flag}</span>{" "}
          <strong>
            {L(`${previewBloc.en} group`, `${previewBloc.ja}グループ`)}
          </strong>
          {" · "}
          {text(lang, goals({ name: preview.name_en }).primary)}
          {" · "}
          {L("Special power:", "特殊能力：")}{" "}
          {text(lang, copy(preview.special_title_en, preview.special_title_ja))}
        </p>
        {closed && (
          <p role="status" className="hint">
            {L(
              "This room is closed to new teams. If your team already joined, use the rejoin form below.",
              "このルームは新しいチームを受け付けていません。参加済みの場合は下の再参加フォームを使ってください。",
            )}
          </p>
        )}
        {!closed && full && (
          <p role="status" className="hint">
            {L(
              "Every country in this room is already taken.",
              "このルームの国はすべて選ばれています。",
            )}
          </p>
        )}
        <button className="primary" disabled={busy || closed || full}>
          {L("Claim country and join", "国を選んで参加")}
        </button>
      </form>
      <details id="join-team">
        <summary>
          {L("Rejoin or add a team device", "再参加・端末を追加")}
        </summary>
        <form onSubmit={(e) => submit(e, "recover")}>
          <label>
            {L("Room code", "ルームコード")}
            <input
              name="room"
              required
              value={joinRoom}
              onChange={(e) => setJoinRoom(e.target.value)}
            />
          </label>
          <label>
            {L("Country", "担当国")}
            <select name="country">
              {INITIAL_COUNTRIES.map((c) => (
                <option key={c.name_en} value={c.name_en}>
                  {countryName(c.name_en, lang)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {L("Team rejoin code", "チーム再参加コード")}
            <input name="code" required autoComplete="off" />
          </label>
          <button disabled={busy}>{L("Rejoin team", "チームに再参加")}</button>
        </form>
      </details>
    </section>
  );
  return (
    <main className="shell" lang={lang === "ja" ? "ja" : "en"}>
      <header className="mast">
        <Link href="/" className="brand">
          Can 1937 <span>Go Right?</span>
        </Link>
        <nav aria-label="Language">
          {["dual", "en", "ja"].map((l) => (
            <button
              key={l}
              aria-pressed={lang === l}
              onClick={() => setLang(l as Lang)}
            >
              {l === "dual" ? "EN / 日本語" : l === "en" ? "English" : "日本語"}
            </button>
          ))}
        </nav>
      </header>
      {!roomLink && (
        <MissionIntro lang={lang} onPractice={() => setPractice(true)} />
      )}
      {practice && (
        <PracticeTutorial
          lang={lang}
          country={chosen}
          onClose={() => setPractice(false)}
        />
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {recovery && (
        <section className="card notice">
          <h2>{L("Save your team rejoin code", "チーム再参加コードを保存")}</h2>
          <p>
            {L(
              "You are the leader. Share this code only with teammates. They can follow your country and review moves.",
              "あなたがリーダーです。コードはチーム内だけで共有してください。メンバーは状況と選択肢を確認できます。",
            )}
          </p>
          <strong className="code">{recovery.code}</strong>
          <button onClick={() => copyCode(recovery.code)}>
            {L("Copy code", "コピー")}
          </button>
          {copied && (
            <p role="status" className="hint">
              {copied === "ok"
                ? L("Copied.", "コピーしました。")
                : L(
                    "Could not copy. Select the code above and copy it by hand.",
                    "コピーできませんでした。上のコードを選択して手動でコピーしてください。",
                  )}
            </p>
          )}
          <a className="button" href={"/dashboard/" + recovery.room}>
            {L("Enter classroom", "ゲームへ進む")}
          </a>
        </section>
      )}
      {roomLink && joinForm}
      {roomLink && (
        <MissionIntro lang={lang} onPractice={() => setPractice(true)} />
      )}
      <div className={roomLink ? "room-link-tools" : "grid two"}>
        {!roomLink && joinForm}
        <details className="card teacher-access" open={teacher || !roomLink}>
          <summary>{L("Teacher workspace", "教員ワークスペース")}</summary>
          {teacher ? (
            <>
              <form onSubmit={(e) => submit(e, "create")}>
                <label>
                  {L("Game title", "ゲーム名")}
                  <input
                    name="title"
                    required
                    defaultValue="Can 1937 Go Right?"
                    maxLength={100}
                  />
                </label>
                <label>
                  {L("Room code (optional)", "ルームコード（任意）")}
                  <input
                    name="room"
                    pattern="[A-Za-z0-9-]{3,20}"
                    placeholder="Auto-generated / 自動生成"
                  />
                </label>
                <label>
                  {L("Game pace", "ゲームの進行")}
                  <select
                    value={automatic ? "class" : "custom"}
                    onChange={(e) => setAutomatic(e.target.value === "class")}
                  >
                    <option value="class">
                      {L("9 rounds · Automatic", "9ラウンド・自動進行")}
                    </option>
                    <option value="custom">
                      {L(
                        "Custom · Teacher starts each round",
                        "カスタム・教員が毎回開始",
                      )}
                    </option>
                  </select>
                </label>
                {automatic && (
                  <p className="pace-note">
                    {L(
                      "Use 8 teams for 16–24 students or 9 for 25. Allow 5–7 minutes to join and practise. Then 50 minutes of play + 2 minutes of recaps. Round 1 lasts 6 minutes, then 5 min 30 sec each. Pause anytime.",
                      "16〜24人は8チーム、25人は9チームが目安。参加・練習5〜7分、プレイ50分＋結果表示2分。初回は6分、以降は各5分30秒。いつでも一時停止できます。",
                    )}
                  </p>
                )}
                <div
                  className="grid two"
                  style={automatic ? { display: "none" } : undefined}
                >
                  <label>
                    {L("Rounds", "ラウンド数")}
                    <input
                      name="rounds"
                      type="number"
                      min={1}
                      max={12}
                      defaultValue={9}
                    />
                  </label>
                  <label>
                    {L("Seconds per round", "1ラウンドの秒数")}
                    <input
                      name="duration"
                      type="number"
                      min={60}
                      max={900}
                      defaultValue={420}
                    />
                  </label>
                </div>
                <button disabled={busy} className="primary">
                  {L("Create classroom", "ルームを作成")}
                </button>
              </form>
              <details>
                <summary>{L("Change password", "パスワード変更")}</summary>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError("");
                    const f = new FormData(e.currentTarget);
                    const r = await fetch("/api/auth/change-password", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        currentPassword: f.get("current"),
                        newPassword: f.get("next"),
                        revokeOtherSessions: true,
                      }),
                    });
                    if (!r.ok)
                      setError(
                        L("Password change failed", "パスワード変更失敗"),
                      );
                    else
                      alert(L("Password updated", "パスワードを更新しました"));
                  }}
                >
                  <label>
                    {L("Current password", "現在のパスワード")}
                    <input
                      name="current"
                      type="password"
                      autoComplete="current-password"
                      required
                    />
                  </label>
                  <label>
                    {L(
                      "New password (12+ characters)",
                      "新しいパスワード（12文字以上）",
                    )}
                    <input
                      name="next"
                      type="password"
                      autoComplete="new-password"
                      minLength={12}
                      required
                    />
                  </label>
                  <button>{L("Update password", "更新")}</button>
                </form>
              </details>
              <h3>{L("Saved games", "保存したゲーム")}</h3>
              {games.length ? (
                games.map((g) => (
                  <a
                    className="saved"
                    key={g.room}
                    href={"/dashboard/" + g.room}
                  >
                    <span>
                      {g.title}
                      <small>{g.room}</small>
                    </span>
                    <span className="pill">
                      {L(PHASE_NAMES[g.phase].en, PHASE_NAMES[g.phase].ja)}
                    </span>
                  </a>
                ))
              ) : (
                <p>
                  {L(
                    "Your first classroom starts here.",
                    "最初のルームを作成しましょう。",
                  )}
                </p>
              )}
              <button
                onClick={async () => {
                  await fetch("/api/auth/sign-out", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: "{}",
                  });
                  location.reload();
                }}
              >
                {L("Sign out", "ログアウト")}
              </button>
            </>
          ) : (
            <>
              <p>
                {L(
                  "Sign in to create and manage your classes. Students do not need accounts.",
                  "ログインして授業を管理できます。学生のアカウントは不要です。",
                )}
              </p>
              <form onSubmit={(e) => submit(e, "login")}>
                <label>
                  {L("Email", "メールアドレス")}
                  <input
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                  />
                </label>
                <label>
                  {L("Password", "パスワード")}
                  <input
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                  />
                </label>
                <button className="primary" disabled={busy}>
                  {L("Teacher sign in", "教員ログイン")}
                </button>
              </form>
            </>
          )}
        </details>
      </div>
      <footer>
        {L(
          "1937 is a simplified classroom simulation. Country labels and mechanics are teaching abstractions.",
          "本作は授業用に簡略化したシミュレーションです。国家分類やルールは学習のための抽象化です。",
        )}
      </footer>
    </main>
  );
}
