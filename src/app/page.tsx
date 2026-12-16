"use client";
import { useEffect, useState } from "react";
import LanguagePicker from "@/components/classroom/LanguagePicker";
import Enrollment from "@/components/classroom/Enrollment";
import Link from "next/link";
import { useLanguage } from "@/lib/preferences";
import { useRouter } from "next/navigation";
import MissionIntro from "@/components/classroom/MissionIntro";
import PracticeTutorial from "@/components/classroom/PracticeTutorial";
import { copy, friendlyError, localizeError, text } from "@/lib/presentation";
import { PHASE_NAMES } from "@/lib/classroom";

import { api, ServerError } from "@/lib/client";
const entryErrors = {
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

export default function Home() {
  const router = useRouter();
  const [teacher, setTeacher] = useState(false),
    [automatic, setAutomatic] = useState(true),
    [games, setGames] = useState<Saved[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [lang, setLang] = useLanguage(),
    [roomLink, setRoomLink] = useState(false),
    [practice, setPractice] = useState(false),
    [joinRoom, setJoinRoom] = useState("");
  const L = (en: string, ja: string) => (lang === "ja" ? ja : en);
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
          if (response.status === 401) {
            setError(
              L(
                "Check your email and password and make sure you have a teacher account.",
                "メールアドレスとパスワードが正しいか、教員用アカウントかを確認してください。",
              ),
            );
          } else if (response.status === 429) {
            setError(
              L(
                "Too many attempts. Wait 10 seconds and try again.",
                "試行回数が多すぎます。10秒待ってからもう一度お試しください。",
              ),
            );
          } else {
            setError(
              L(
                "Teacher sign-in is unavailable. Please try again later.",
                "現在、教員ログインを利用できません。しばらくしてからもう一度お試しください。",
              ),
            );
          }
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
        router.push("/dashboard/" + result.room);
      }
    } catch (e) {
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
    <Enrollment
      lang={lang}
      room={joinRoom}
      setRoom={setJoinRoom}
      linked={roomLink}
    />
  );
  return (
    <main className="shell" lang={lang}>
      <header className="mast">
        <Link href="/" className="brand">
          Can 1937 <span>Go Right?</span>
        </Link>
        <LanguagePicker lang={lang} onChange={setLang} />
      </header>
      {!roomLink && (
        <MissionIntro lang={lang} onPractice={() => setPractice(true)} />
      )}
      {practice && (
        <PracticeTutorial
          lang={lang}
          country="UK"
          onClose={() => setPractice(false)}
        />
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {roomLink && joinForm}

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
                    placeholder={L("Auto-generated", "自動生成")}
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
                      "Use 8 teams for 16~24 students or 9 for 25. Allow 5~7 minutes to join and practise. Then 50 minutes of play + 2 minutes of recaps. Round 1 lasts 6 minutes, then 5 min 30 sec each. Pause anytime.",
                      "16~24人は8チーム、25人は9チームが目安。参加・練習5~7分、プレイ50分＋結果表示2分。初回は6分、以降は各5分30秒。いつでも一時停止できます。",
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
