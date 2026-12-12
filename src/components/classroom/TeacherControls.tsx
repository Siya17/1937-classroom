"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Image from "next/image";
import { api } from "@/lib/client";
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
  const [secret, setSecret] = useState(""),
    [error, setError] = useState(""),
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
          "Change access for this team?",
          "このチームのアクセス権を変更しますか？",
        ),
      )
    )
      return;
    setWorking(true);
    try {
      const result = await api<{ code?: string }>({
        op,
        room: view.room,
        country,
      });
      if (result.code)
        setSecret(countryName(country, lang) + ": " + result.code);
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
        rounds: s.totalRounds,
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
        <h2>{L("Teacher controls", "教員の操作")}</h2>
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
            <h3>{L("Round progress", "ラウンドの進み具合")}</h3>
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
          {(s.phase === "LOBBY" ||
            (!s.automatic && s.phase === "BETWEEN_ROUNDS")) && (
            <button
              className="primary"
              disabled={busy || view.teams.length < 2}
              onClick={() => send({ type: "START" })}
            >
              {s.phase === "LOBBY"
                ? L("Start first round", "最初のラウンドを開始")
                : L("Start next round", "次のラウンド開始")}
            </button>
          )}
          {s.automatic && s.phase === "BETWEEN_ROUNDS" && (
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
        <JoiningCode room={view.room} lang={lang} showQr={showQr} />
        {s.phase === "LOBBY" && (
          <button onClick={() => setShowQr(!showQr)}>
            {showQr
              ? L("Hide joining QR", "参加用QRを隠す")
              : L("Show joining QR", "参加用QRを表示")}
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
        {secret && (
          <aside className="notice">
            <p>
              {L(
                "Share this only with the team. Their old devices have been signed out.",
                "対象チームだけに共有してください。古い端末はログアウトしました。",
              )}
            </p>
            <strong className="code">{secret}</strong>
            <button onClick={() => setSecret("")}>
              {L("Hide code", "コードを閉じる")}
            </button>
          </aside>
        )}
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
            <div className="controls">
              <button
                disabled={working}
                onClick={() => roster("rotate", t.country)}
              >
                {L("Reset team code", "チームコードを更新")}
              </button>
              <button
                disabled={working}
                onClick={() => roster("revoke", t.country)}
              >
                {L("Sign out team devices", "チームの端末を解除")}
              </button>
              {s.phase === "LOBBY" && (
                <button
                  disabled={working}
                  onClick={() => roster("remove", t.country)}
                >
                  {L("Remove team", "チームを削除")}
                </button>
              )}
            </div>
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
              <select name="resource">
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
        {["FINISHED", "ARCHIVED", "LOBBY"].includes(s.phase) && (
          <button
            className="danger"
            onClick={async () => {
              if (
                prompt(
                  L(
                    "Type the room code to permanently delete this game",
                    "完全削除するにはルームコードを入力",
                  ),
                ) !== view.room
              )
                return;
              try {
                await api({ op: "delete", room: view.room });
                router.push("/");
              } catch {
                setError(L("Deletion failed.", "削除できませんでした。"));
              }
            }}
          >
            {L("Delete this game permanently", "ゲームを完全に削除")}
          </button>
        )}
      </div>
    </section>
  );
}
