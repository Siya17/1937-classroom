"use client";
import { SymbolIcon } from "./Symbols";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Image from "next/image";
import { api } from "@/lib/client";
import { canDeleteGame, type State } from "@/lib/classroom";
import {
  RESOURCE_INFO,
  countryName,
  text,
  copy,
  type Lang,
  type Resource,
} from "@/lib/presentation";
import { roundProgress } from "@/lib/progress";
import TeamRoles from "./TeamRoles";
import { ORDERS_PER_ROUND } from "@/lib/rules";
import type { RoomView, Send } from "@/lib/view";
export function JoiningCode({
  room,
  lang,
  showQr,
}: {
  room: string;
  lang: Lang;
  showQr: boolean;
}) {
  const [qr, setQr] = useState<{ room: string; image: string }>();
  useEffect(() => {
    if (!showQr) return;
    let active = true;
    const url = new URL("/", location.origin);
    url.searchParams.set("room", room);
    import("qrcode")
      .then(({ toDataURL }) => toDataURL(url.href))
      .then((image) => {
        if (active) setQr({ room, image });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [room, showQr]);
  return (
    <div className="joining-code">
      <p>
        {text(lang, copy("Room code", "ルームコード"))}: <strong>{room}</strong>
      </p>
      {showQr && qr?.room === room && (
        <Image
          src={qr.image}
          alt={text(lang, copy("Classroom joining code", "参加用QRコード"))}
          width={220}
          height={220}
          unoptimized
        />
      )}
    </div>
  );
}
export function BreakControls({
  state: s,
  lang,
  send,
  busy,
}: {
  state: State;
  lang: Lang;
  send: Send;
  busy: boolean;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  if (s.phase === "BETWEEN_ROUNDS") {
    return (
      <>
        {s.automatic && (
          <button
            disabled={busy}
            onClick={() =>
              send({ type: s.deadline === null ? "RESUME" : "PAUSE" })
            }
          >
            {s.deadline === null
              ? L("Resume recap", "結果表示を再開")
              : L("Pause recap", "結果表示を一時停止")}
          </button>
        )}
        {s.deadline === null && (
          <button
            className="primary"
            disabled={busy}
            onClick={() => send({ type: "START" })}
          >
            {L("Start next round", "次のラウンド開始")}
          </button>
        )}
        <button
          disabled={busy}
          onClick={() => {
            if (
              confirm(
                L(
                  `Finish the game after round ${s.round}? Final scores will include any peace bonus. You cannot resume this game.`,
                  `ラウンド${s.round}でゲームを終了しますか？条件を満たす場合は平和ボーナスを加えて最終得点を確定します。再開はできません。`,
                ),
              )
            )
              send({ type: "FINISH" });
          }}
        >
          {L("Finish game early", "ここでゲームを終了")}
        </button>
      </>
    );
  }
  if (
    !s.automatic ||
    s.round >= s.totalRounds ||
    (s.phase !== "RUNNING" && s.phase !== "PAUSED")
  )
    return null;
  return (
    <button
      disabled={busy}
      aria-pressed={!!s.pauseAfterRound}
      onClick={() =>
        send({ type: s.pauseAfterRound ? "CANCEL_HOLD" : "HOLD_AFTER_ROUND" })
      }
    >
      {s.pauseAfterRound
        ? L("Pause scheduled · Cancel", "停止予約済み・取り消す")
        : L("Pause after this round", "このラウンドの後で一時停止")}
    </button>
  );
}

export default function TeacherControls({
  view,
  lang,
  send,
  busy,
  refresh,
}: {
  view: RoomView;
  lang: Lang;
  send: Send;
  busy: boolean;
  refresh: () => Promise<unknown>;
}) {
  const router = useRouter();
  const [resource, setResource] = useState<Resource>("econ");
  const [error, setError] = useState(""),
    [showQr, setShowQr] = useState(false),
    // A roster change or rematch is in flight; stops double clicks.
    [working, setWorking] = useState(false);
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    s = view.state,
    progress = roundProgress(s);
  function closeEarly() {
    if (
      confirm(
        L(
          progress.waiting.length
            ? "Close now? Unanswered offers will expire."
            : "Close and score this round now?",
          progress.waiting.length
            ? "未回答の提案は期限切れになります。終了しますか？"
            : "ラウンドを終了して採点しますか？",
        ),
      )
    )
      send({ type: "CLOSE" });
  }
  async function roster(op: string, country: string) {
    if (
      !confirm(
        L(
          "Remove this country and sign out its students?",
          "この国の参加者を全員ログアウトさせますか？",
        ),
      )
    )
      return;
    setWorking(true);
    try {
      await api({ op, room: view.room, country });
      await refresh();
    } catch {
      setError(
        L(
          "The access change could not be completed. Please try again.",
          "アクセス権を変更できませんでした。再試行してください。",
        ),
      );
    } finally {
      setWorking(false);
    }
  }
  async function rematch() {
    if (
      !confirm(
        L(
          "Create a new room with the same title and settings? This room stays as it is.",
          "同じタイトル・設定で新しいルームを作成しますか？このルームはそのまま残ります。",
        ),
      )
    )
      return;
    setWorking(true);
    try {
      const r = await api<{ room: string }>({
        op: "create",
        title: view.title,
        rounds: s.plannedRounds ?? s.totalRounds,
        duration: s.duration,
        automatic: s.automatic,
      });
      router.push("/dashboard/" + r.room);
    } catch {
      setError(
        L(
          "Could not create a rematch.",
          "再戦用ルームを作成できませんでした。",
        ),
      );
      setWorking(false);
    }
  }
  async function download(csv = false) {
    try {
      const data = await api<{ export: unknown }>({
        op: "export",
        room: view.room,
      });
      const rows = [
        [
          "Country",
          ...Object.values(RESOURCE_INFO).map((r) => r.en),
          "Occupier",
        ],
        ...s.countries.map((c) => [
          countryName(c.name, "en"),
          c.econ,
          c.mil,
          c.pol,
          c.dip,
          c.vp,
          c.master ?? "",
        ]),
      ];
      const content = csv
        ? "\uFEFF" +
          rows
            .map((row) =>
              row
                .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
                .join(","),
            )
            .join("\r\n")
        : JSON.stringify(data.export, null, 2);
      const url = URL.createObjectURL(
        new Blob([content], {
          type: csv ? "text/csv;charset=utf-8" : "application/json",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = view.room + (csv ? ".csv" : ".json");
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError(
        L(
          "Export failed. Try again.",
          "出力できませんでした。再試行してください。",
        ),
      );
    }
  }
  return (
    <section className="panel">
      <div className="panel-body">
        <h2>
          <SymbolIcon id="leader" /> {L("Teacher controls", "教員の操作")}
        </h2>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {!["FINISHED", "ARCHIVED"].includes(s.phase) && (
          <TeamRoles view={view} lang={lang} refresh={refresh} />
        )}
        {progress.open && (
          <section
            className="progress"
            aria-label={L("Round progress", "ラウンドの進み具合")}
          >
            <h3>
              <SymbolIcon id="timer" />{" "}
              {L("Round progress", "ラウンドの進み具合")}
            </h3>
            <p role="status">
              <strong>
                {L(
                  `${progress.done} of ${progress.total} teams finished`,
                  `${progress.total}チーム中${progress.done}チームが完了`,
                )}
              </strong>
            </p>
            <div
              className="meter"
              role="meter"
              aria-label={L("Teams finished", "完了したチーム")}
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={progress.done}
            >
              <span
                style={{
                  width: `${(progress.done / Math.max(1, progress.total)) * 100}%`,
                }}
              />
            </div>
            <p>
              {L(
                `Waiting for replies: ${progress.waiting.map((n) => countryName(n, "en")).join(", ") || "—"}`,
                `返答待ちの国：${progress.waiting.map((n) => countryName(n, "ja")).join("、") || "なし"}`,
              )}
            </p>
            {progress.idle.length > 0 && (
              <p>
                {L("No action yet", "まだ行動していません")}:{" "}
                {progress.idle.map((n) => countryName(n, lang)).join(", ")}
              </p>
            )}
            {progress.allDone && (
              <p className="hint">
                {L(
                  "Every team has finished. You can close the round early.",
                  "全チームが完了しました。ラウンドを早めに終了できます。",
                )}{" "}
                <button disabled={busy} onClick={closeEarly}>
                  {L("Close round early", "ラウンドを終了")}
                </button>
              </p>
            )}
          </section>
        )}
        <div className="controls">
          {s.phase === "LOBBY" && (
            <button
              className="primary"
              disabled={busy || view.teams.length < 2}
              onClick={() => send({ type: "START" })}
            >
              {L("Start first round", "最初のラウンドを開始")}
            </button>
          )}
          <BreakControls
            state={s}
            lang={lang}
            send={send}
            busy={busy || working}
          />
          {s.phase === "RUNNING" && (
            <button disabled={busy} onClick={() => send({ type: "PAUSE" })}>
              {L("Pause round", "一時停止")}
            </button>
          )}
          {s.phase === "PAUSED" && (
            <button disabled={busy} onClick={() => send({ type: "RESUME" })}>
              {L("Resume round", "再開")}
            </button>
          )}
          {["RUNNING", "PAUSED"].includes(s.phase) && (
            <button disabled={busy} onClick={closeEarly}>
              {L("Close round early", "ラウンドを終了")}
            </button>
          )}
          {s.phase === "LOBBY" && (
            <button disabled={busy} onClick={() => send({ type: "LOCK" })}>
              {s.locked
                ? L("Open joining", "参加受付を開く")
                : L("Close joining", "参加受付を締切")}
            </button>
          )}
        </div>
        {s.phase === "LOBBY" && (
          <p>
            {view.teams.length} {L("country teams joined", "か国が参加済み")} ·{" "}
            {L("At least two to start", "開始には2か国以上が必要")}
          </p>
        )}
        {(progress.open || s.phase === "BETWEEN_ROUNDS") && (
          <section className="late-joining">
            <div className="controls">
              <button
                disabled={busy || working}
                onClick={() =>
                  send({
                    type: s.lateJoining ? "CLOSE_JOINING" : "OPEN_JOINING",
                  })
                }
              >
                {s.lateJoining
                  ? L("Close joining", "参加受付を締切")
                  : L("Add students", "生徒を追加")}
              </button>
              <strong role="status">
                {s.lateJoining
                  ? L("Joining open", "参加受付中")
                  : L("Joining closed", "参加受付停止中")}
              </strong>
            </div>
            <p>
              {L(
                "Students can join existing teams until the next round starts. If a team is full, use + Seat in Student roster.",
                "次のラウンド開始まで、参加中のチームに加われます。満員の場合は参加者名簿で「定員＋1」を選んでください。",
              )}
            </p>
          </section>
        )}
        <JoiningCode
          room={view.room}
          lang={lang}
          showQr={s.phase === "LOBBY" ? showQr && !s.locked : !!s.lateJoining}
        />
        {s.phase === "LOBBY" && (
          <button onClick={() => setShowQr(!showQr)}>
            {showQr
              ? L("Hide joining QR", "参加用QRを隠す")
              : L("Show joining QR", "参加用QRを表示")}
          </button>
        )}
        {canDeleteGame(s) && (
          <button
            className="danger"
            disabled={busy || working}
            onClick={async () => {
              const typed = prompt(
                L(
                  `Permanently delete ${view.title}, including all scores and student seats? Type the room code ${view.room} to confirm.`,
                  `「${view.title}」の得点と参加者名簿を含む全記録を完全に削除しますか？確認のためルームコード ${view.room} を入力してください。`,
                ),
              );
              if (typed === null) return;
              if (typed.trim().toUpperCase() !== view.room) {
                setError(
                  L(
                    "Room code did not match. Nothing was deleted.",
                    "ルームコードが一致しないため、削除しませんでした。",
                  ),
                );
                return;
              }
              setWorking(true);
              try {
                await api({
                  op: "delete",
                  room: view.room,
                  gameId: view.gameId,
                });
                router.replace("/");
              } catch {
                setWorking(false);
                setError(
                  L(
                    "Deletion failed. Check that the game is still paused or finished.",
                    "削除できませんでした。一時停止中または終了済みか確認してください。",
                  ),
                );
              }
            }}
          >
            {L("Delete this game permanently", "ゲームを完全に削除")}
          </button>
        )}
        <details className="teacher-secondary">
          <summary>
            {L("Game records and administration", "ゲーム記録・管理")}
          </summary>
          <div className="controls">
            {["FINISHED", "LOBBY"].includes(s.phase) && (
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      L(
                        "Archive this game? It becomes read-only and cannot be reopened.",
                        "このゲームをアーカイブしますか？閲覧専用になり、再開できません。",
                      ),
                    )
                  )
                    send({ type: "ARCHIVE" });
                }}
              >
                {L("Archive game", "アーカイブ")}
              </button>
            )}
            <button onClick={() => download()}>
              {L("Download game record", "ゲーム記録をダウンロード")}
            </button>
            <button onClick={() => download(true)}>
              {L("Download score table", "得点表をダウンロード")}
            </button>
            <button disabled={working} onClick={rematch}>
              {L("Create rematch", "再戦用ルームを作成")}
            </button>
          </div>
        </details>

        <h3>
          {L("Class roster", "参加チーム")} ({view.teams.length})
        </h3>
        {view.teams.map((t) => (
          <article className="dispatch" key={t.country}>
            <strong>
              {countryName(t.country, lang)} · {t.name}
            </strong>
            {progress.open && (
              <small>
                {" "}
                {L(
                  `Actions used: ${progress.used(t.country)} of ${ORDERS_PER_ROUND}`,
                  `使用した行動: ${progress.used(t.country)} / ${ORDERS_PER_ROUND}`,
                )}
                {progress.held(t.country) > 0 &&
                  L(
                    ` · ${progress.held(t.country)} held by an offer`,
                    `・提案で確保中 ${progress.held(t.country)}`,
                  )}
              </small>
            )}

            {s.phase === "LOBBY" && (
              <button
                disabled={working}
                onClick={() => roster("remove", t.country)}
              >
                {L("Remove team", "チームを削除")}
              </button>
            )}
          </article>
        ))}
        <details className="teacher-secondary">
          <summary>
            {L("Adjust resources or victory points", "資源・勝利点の調整")}
          </summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                delta = Number(f.get("delta"));
              if (!Number.isInteger(delta) || delta === 0) {
                setError(
                  L(
                    "Enter a whole number other than 0 to add or subtract.",
                    "0以外の整数を入力してください。",
                  ),
                );
                return;
              }
              setError("");
              send({
                type: "ADJUST",
                target: String(f.get("country")),
                resource: String(f.get("resource")),
                delta,
                reason: String(f.get("reason")),
              });
            }}
          >
            <label>
              {L("Country", "国")}
              <select name="country">
                {s.countries.map((c) => (
                  <option key={c.name} value={c.name}>
                    {countryName(c.name, lang)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {L("Resource or score", "資源または得点")}
              <SymbolIcon id={resource} />
              <select
                name="resource"
                value={resource}
                onChange={(e) => setResource(e.target.value as Resource)}
              >
                {(Object.keys(RESOURCE_INFO) as Resource[]).map((r) => (
                  <option key={r} value={r}>
                    {text(lang, RESOURCE_INFO[r])}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {L("Amount to add or subtract", "増減させる数値")}
              <input
                name="delta"
                type="number"
                min={-15}
                max={15}
                step={1}
                required
                defaultValue={1}
              />
            </label>
            <label>
              {L("Reason", "理由")}
              <input name="reason" required maxLength={300} />
            </label>
            <button
              disabled={busy || ["FINISHED", "ARCHIVED"].includes(s.phase)}
            >
              {L("Apply adjustment", "調整を適用")}
            </button>
          </form>
        </details>
      </div>
    </section>
  );
}
