"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api, ServerError } from "@/lib/client";
import { useLanguage, usePreference } from "@/lib/preferences";
import {
  PHASE_NAMES,
  projectedRoundScore,
  type Command,
  type Event,
} from "@/lib/classroom";
import { EVENT_DECK } from "@/lib/gameEngine";
import {
  countryName,
  RESOURCE_INFO,
  text,
  copy,
  friendlyError,
  goals,
  readable,
  type Lang,
  type Resource,
  type ActionId,
} from "@/lib/presentation";
import { getNotices, type Notice } from "@/lib/notifications";
import { cursorOf, mergeReply, type Reply } from "@/lib/sync";
import type { RoomView } from "@/lib/view";
import CountryDossier from "@/components/classroom/CountryDossier";
import ActionCards from "@/components/classroom/ActionCards";
import ActionReview from "@/components/classroom/ActionReview";
import DispatchCenter from "@/components/classroom/DispatchCenter";
import ProjectionBoard from "@/components/classroom/ProjectionBoard";
import TensionMeter from "@/components/classroom/TensionMeter";
import { roundProgress } from "@/lib/progress";
import PracticeTutorial from "@/components/classroom/PracticeTutorial";
import TeacherControls, {
  JoiningCode,
} from "@/components/classroom/TeacherControls";
import ResourceDisplay from "@/components/classroom/ResourceDisplay";
import WorldSituation from "@/components/classroom/WorldSituation";
import HelpPanel from "@/components/classroom/HelpPanel";
type Pending = { command: Command; requestId: string };
export default function DashboardClient({ roomCode }: { roomCode: string }) {
  const [view, setView] = useState<RoomView | null>(null),
    [error, setError] = useState(""),
    [connected, setConnected] = useState(false),
    [now, setNow] = useState(0),
    [offset, setOffset] = useState(0),
    [selectedTab, setTab] = useState<string | null>(null),
    [action, setAction] = useState<ActionId | null>(null),
    [target, setTarget] = useState(""),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState<Pending | null>(null),
    [practice, setPractice] = useState(false),
    [forceBriefing, setForceBriefing] = useState(false),
    [selectedOffer, setSelectedOffer] = useState<string>(),
    [results, setResults] = useState<{
      events: Event[];
      command: Command;
    } | null>(null),
    [projection, setProjection] = useState(false);
  const [lang, setLang] = useLanguage(),
    [sound, setSound] = usePreference("1937-sound", false);
  const tab = selectedTab ?? (view?.teacher ? "teacher" : "decisions");
  const preferenceKey =
    (view?.gameId ?? roomCode) + ":" + (view?.country ?? "teacher");
  const [acknowledged, setAcknowledged, briefReady] = usePreference(
      "1937-briefing-v1:" + preferenceKey,
      false,
    ),
    [seen, setSeen, seenReady] = usePreference<string[]>(
      "1937-notified-v1:" + preferenceKey,
      [],
    ),
    [read, setRead, readReady] = usePreference<string[]>(
      "1937-read-v1:" + preferenceKey,
      [],
    );
  const audio = useRef<AudioContext | null>(null);
  const announced = useRef(new Set<string>());
  // The view on screen, readable from async code without re-creating callbacks.
  const viewRef = useRef<RoomView | null>(null);
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  // Puts `next` on screen unless it is older than what is already shown (a slow
  // poll can finish after a newer command reply).
  const show = useCallback((next: RoomView) => {
    const held = viewRef.current;
    if (held && held.gameId === next.gameId && next.version < held.version)
      return false;
    viewRef.current = next;
    setView(next);
    setNow(Date.now());
    setOffset(next.serverNow - Date.now());
    return true;
  }, []);
  const refresh = useCallback(async () => {
    try {
      const held = viewRef.current;
      // The cursor lets the server answer "unchanged" or send only what is new
      // instead of the whole game history on every poll.
      const reply = await api<Reply>({
        op: "state",
        room: roomCode,
        ...(held ? { since: cursorOf(held) } : {}),
      });
      // A command reply replaced the view while this poll was in flight, so
      // this answer was computed against a cursor that is no longer ours.
      if (viewRef.current !== held) return viewRef.current?.state.phase;
      let merged = mergeReply(held, reply);
      if (merged.kind === "resync") {
        const full = await api<RoomView>({ op: "state", room: roomCode });
        if (viewRef.current !== held) return viewRef.current?.state.phase;
        merged = { kind: "view", view: full };
      }
      setConnected(true);
      if (merged.kind === "unchanged") {
        // Nothing to redraw. Keep the clock offset current, but only re-render
        // when it has really drifted rather than on network jitter.
        const next = merged.serverNow - Date.now();
        setOffset((old) => (Math.abs(old - next) > 250 ? next : old));
        return held?.state.phase;
      }
      show(merged.view);
      return merged.view.state.phase;
    } catch (e) {
      setConnected(false);
      setError(friendlyError(e, lang));
    }
  }, [roomCode, lang, show]);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const phase = await refresh();
      if (!stopped)
        timer = setTimeout(poll, phase === "RUNNING" ? 2500 : 10000);
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [refresh, view?.state.phase]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const saved = sessionStorage.getItem("pending_" + roomCode);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.command && typeof parsed.requestId === "string")
            setPending(parsed);
        }
      } catch {}
    });
  }, [roomCode]);
  const notices = useMemo(
    () => (view?.country ? getNotices(view.state, view.country, lang) : []),
    [view, lang],
  );
  const visibleNotices =
    seenReady && readReady
      ? notices.filter((n) => !seen.includes(n.id) && !read.includes(n.id))
      : [];
  useEffect(() => {
    if (!seenReady || !readReady) return;
    const fresh = notices.filter(
      (n) =>
        !seen.includes(n.id) &&
        !read.includes(n.id) &&
        !announced.current.has(n.id),
    );
    fresh.forEach((n) => announced.current.add(n.id));
    if (!fresh.length || !sound || !audio.current) return;
    try {
      const oscillator = audio.current.createOscillator(),
        gain = audio.current.createGain();
      gain.gain.setValueAtTime(0.04, audio.current.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        audio.current.currentTime + 0.18,
      );
      oscillator.frequency.value = 660;
      oscillator.connect(gain);
      gain.connect(audio.current.destination);
      oscillator.start();
      oscillator.stop(audio.current.currentTime + 0.2);
    } catch {}
  }, [notices, read, readReady, seen, seenReady, sound]);
  async function send(command: Command, retryId?: string) {
    if (practice) {
      setError(
        L(
          "Close practice before making a real decision.",
          "本番の行動をするには練習を閉じてください。",
        ),
      );
      return;
    }
    if (pending && !retryId) {
      setError(
        L(
          "Resolve your pending request first.",
          "保留中の操作を先に確認してください。",
        ),
      );
      return;
    }
    setBusy(true);
    setError("");
    setResults(null);
    const request = {
      command: { ...command, round: command.round ?? view?.state.round },
      requestId: retryId ?? crypto.randomUUID(),
    };
    setPending(request);
    sessionStorage.setItem("pending_" + roomCode, JSON.stringify(request));
    let shown = false;
    try {
      const reply = await api<Partial<RoomView> & { events?: Event[] }>({
        op: "command",
        room: roomCode,
        ...request,
      });
      setPending(null);
      sessionStorage.removeItem("pending_" + roomCode);
      setResults({ events: reply.events ?? [], command: request.command });
      // The reply already holds the current room, so skip the extra fetch.
      // (A replayed request returns only its stored result; that one refreshes.)
      if (reply.state) shown = show(reply as RoomView);
    } catch (e) {
      if (e instanceof ServerError) {
        setPending(null);
        sessionStorage.removeItem("pending_" + roomCode);
        if (e.view) shown = show(e.view);
      }
      setError(friendlyError(e, lang));
    } finally {
      if (!shown) await refresh();
      setBusy(false);
    }
  }
  function navigate(next: string) {
    setTab(next);
    requestAnimationFrame(() => {
      const panel = document.getElementById("main-workspace");
      panel?.focus({ preventScroll: true });
      panel?.scrollIntoView({ block: "start" });
    });
  }
  function openBriefing() {
    setForceBriefing(true);
    setTab("decisions");
    requestAnimationFrame(() =>
      document
        .getElementById("country-briefing")
        ?.scrollIntoView({ block: "start" }),
    );
  }
  function review(notice: Notice) {
    const { id, proposalId, kind } = notice;
    setRead(Array.from(new Set([...read, id])));
    setTab(proposalId ? "diplomacy" : kind === "round" ? "decisions" : "world");
    setSelectedOffer(proposalId);
    requestAnimationFrame(() => {
      document
        .getElementById(
          proposalId ? "dispatch-" + proposalId : "main-workspace",
        )
        ?.focus();
    });
  }
  if (!view)
    return (
      <main className="shell">
        <Link href="/">
          ← {L("Home and team joining", "ホーム・チームへの参加")}
        </Link>
        <section className="panel panel-body">
          <h1>{roomCode}</h1>
          <p role="status">
            {error || L("Opening your command room…", "作戦室に接続中…")}
          </p>
          <button onClick={refresh}>{L("Reconnect", "再接続")}</button>
        </section>
      </main>
    );
  const s = view.state,
    c = s.countries.find((c) => c.name === view.country),
    seconds = Math.ceil(
      s.phase === "PAUSED"
        ? s.remaining
        : s.deadline
          ? Math.max(0, (s.deadline - now - offset) / 1000)
          : 0,
    ),
    offers = s.proposals.filter(
      (p) => p.to === c?.name && p.status === "PENDING",
    );
  const noticeTitles = {
    offer: L("Incoming proposal", "新しい提案"),
    reply: L("Treaty reply", "提案への返答"),
    news: L("World news", "世界ニュース"),
    round: L("Round closed", "ラウンド終了"),
    event: L("Country update", "自国への連絡"),
  };
  const event = EVENT_DECK.find((e) => e.code === s.event);
  const needsBriefing =
    !!c && (forceBriefing || (!acknowledged && s.phase === "LOBBY"));
  const lastSummary = s.summaries.at(-1),
    progress = roundProgress(s);
  const roundClosed = ["BETWEEN_ROUNDS", "FINISHED", "ARCHIVED"].includes(
    s.phase,
  );
  const clock =
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  const debriefPrompt = L(
    "Which choice helped your country but made cooperation harder for the room?",
    "自国にとって有利でも、他国との協力を難しくした選択は何でしたか？",
  );
  const worldEvent =
    event && text(lang, readable(copy(event.desc_en, event.desc_ja)));
  if (projection) {
    return (
      <main className="command-room projected">
        <header className="command-header">
          <div>
            <h1>{view.title}</h1>
            <p>{text(lang, PHASE_NAMES[s.phase])}</p>
          </div>
          <button onClick={() => setProjection(false)}>
            {L("Leave projection view", "投影表示を終了")}
          </button>
        </header>
        {!connected && (
          <p role="status">
            {L("Connection lost. Trying again…", "接続が切れました。再接続中…")}
          </p>
        )}
        {s.phase === "LOBBY" ? (
          <section className="panel panel-body projection-phase">
            <h2>
              {s.locked
                ? L("Joining is closed", "参加受付は終了しました")
                : L("Join the classroom", "授業に参加")}
            </h2>
            <JoiningCode room={roomCode} lang={lang} showQr={!s.locked} />
            <p>
              {view.teams.length} {L("country teams joined", "か国が参加済み")}
            </p>
          </section>
        ) : (
          <>
            {!roundClosed && (
              <section className="panel panel-body projection-phase">
                <h2>
                  {L("Round", "ラウンド")} {s.round} / {s.totalRounds}
                </h2>
                <p
                  className="timer"
                  aria-label={L("Time remaining", "残り時間")}
                >
                  {clock}
                </p>
              </section>
            )}
            {roundClosed && (
              <section className="panel panel-body projection-phase">
                <h2>
                  {s.phase === "BETWEEN_ROUNDS"
                    ? L("Round discussion", "ラウンドの振り返り")
                    : L("Final results", "最終結果")}
                </h2>
                <p>{debriefPrompt}</p>
                <WorldSituation state={s} lang={lang} standingsOnly />
              </section>
            )}
            <ProjectionBoard
              view={view}
              lang={lang}
              hideStandings={roundClosed}
            />
          </>
        )}
      </main>
    );
  }
  const outcomeChanges = new Map<
    string,
    {
      country: string;
      before: NonNullable<Event["changes"]>[number]["before"];
      after: NonNullable<Event["changes"]>[number]["after"];
    }
  >();
  for (const e of results?.events ?? [])
    for (const change of e.changes ?? []) {
      const old = outcomeChanges.get(change.country);
      outcomeChanges.set(change.country, {
        ...change,
        before: old?.before ?? change.before,
      });
    }
  return (
    <main className="command-room">
      <header className="command-header">
        <div>
          <h1>{view.title}</h1>
          <p>
            {c
              ? countryName(c.name, lang)
              : L("Teacher workspace", "教員ワークスペース")}{" "}
            · {L("Round", "ラウンド")} {s.round} / {s.totalRounds} ·{" "}
            {text(lang, PHASE_NAMES[s.phase])}
          </p>
        </div>
        <div className="header-status">
          <div
            className={
              "timer " + (seconds < 30 && s.phase === "RUNNING" ? "urgent" : "")
            }
            aria-label={L("Time remaining", "残り時間")}
          >
            {clock}
          </div>
          {!projection && s.phase !== "LOBBY" && (
            <TensionMeter
              tension={s.tension}
              generalWar={s.generalWar}
              lang={lang}
            />
          )}
          <strong className="actions-remaining">
            {c
              ? L(
                  `${2 - c.used} team ${2 - c.used === 1 ? "action" : "actions"} remaining`,
                  `チームの残り行動 ${2 - c.used}回`,
                )
              : progress.open
                ? L(
                    `${progress.done} of ${progress.total} teams finished`,
                    `${progress.total}チーム中${progress.done}チームが完了`,
                  )
                : L("Classroom controls", "教室の進行")}
          </strong>
        </div>
      </header>
      {view.teacher && (
        <button
          className="projection-button"
          onClick={() => setProjection(true)}
        >
          {L("Projection view", "投影表示")}
        </button>
      )}
      <aside
        className="notification-banner"
        aria-label={L("Game updates", "ゲームからの連絡")}
        aria-live="polite"
        aria-relevant="additions"
      >
        {visibleNotices.slice(0, 3).map((notice) => (
          <article
            className={"notification-card notification-" + notice.kind}
            key={notice.id}
          >
            <strong>{noticeTitles[notice.kind]}</strong>
            <p>
              {notice.headline && (
                <>
                  <b>{notice.headline}</b>
                  <br />
                </>
              )}
              {notice.message}
            </p>
            <div className="notification-actions">
              <button onClick={() => review(notice)}>
                {notice.kind === "offer"
                  ? L("Review offer", "提案を確認")
                  : notice.kind === "round"
                    ? L("View standings", "順位表を確認")
                    : L("View update", "連絡を確認")}
              </button>
              <button
                onClick={() => setSeen([...seen, notice.id])}
                aria-label={
                  L("Dismiss", "閉じる") + " · " + noticeTitles[notice.kind]
                }
              >
                {L("Dismiss", "閉じる")}
              </button>
            </div>
          </article>
        ))}
        {visibleNotices.length > 3 && (
          <small>
            {L(
              `${visibleNotices.length - 3} more updates`,
              `ほか ${visibleNotices.length - 3}件の連絡`,
            )}
          </small>
        )}
      </aside>
      {error && (
        <p className="error" role="alert">
          {error}
          <button onClick={() => setError("")}>{L("Dismiss", "閉じる")}</button>
        </p>
      )}
      {pending && (
        <aside className="notice">
          <p>
            {L(
              "Your request is awaiting confirmation. A retry will never spend your action twice.",
              "操作の結果を確認中です。再試行しても行動を二重に消費しません。",
            )}
          </p>
          <button
            disabled={busy || !connected}
            onClick={() => send(pending.command, pending.requestId)}
          >
            {L("Retry pending request", "保留中の操作を再試行")}
          </button>
        </aside>
      )}
      {s.phase === "LOBBY" && (
        <aside className="phase-banner">
          <strong>
            {L(
              "Gather your team and read your country card.",
              "チームで集まり、国のカードを読みましょう。",
            )}
          </strong>
          <p>
            {L(
              "At least two countries must join. Your teacher will start the first round. Countries with no team will not take part.",
              "2か国以上が必要です。教員が最初のラウンドを始めます。未参加の国はゲームに入りません。",
            )}{" "}
            {L("Room code", "ルームコード")}: <strong>{roomCode}</strong>
          </p>
        </aside>
      )}
      {roundClosed && (
        <aside className="phase-banner">
          <h2>
            {s.phase === "BETWEEN_ROUNDS"
              ? L("Time to discuss the round", "ラウンドを振り返りましょう")
              : L("Final results", "最終結果")}
          </h2>
          <p>
            {L(
              "Which choice helped your country but made cooperation harder for the room?",
              "自国にとって有利でも、他国との協力を難しくした選択は何でしたか？",
            )}
          </p>
          {c && lastSummary && (
            <strong>
              {L(
                `+${lastSummary.scores[c.name]} at round close · ${c.vp} total victory points`,
                `ラウンド終了時に+${lastSummary.scores[c.name]}点・合計${c.vp}点`,
              )}
            </strong>
          )}
        </aside>
      )}
      {event && !roundClosed && (
        <details className="round-event">
          <summary>
            {L("World event", "世界の出来事")}:{" "}
            {text(lang, copy(event.name_en, event.name_ja))}
          </summary>
          <p>{worldEvent}</p>
        </details>
      )}
      <nav
        className="room-navigation"
        aria-label={L("Classroom navigation", "教室のナビゲーション")}
      >
        {[
          ...(c
            ? [
                ["decisions", copy("Decisions", "行動")],
                ["diplomacy", copy("Diplomacy", "外交")],
              ]
            : []),
          ["world", copy("World", "情勢")],
          ["help", copy("Help", "ヘルプ")],
          ...(view.teacher
            ? [["teacher", copy("Teacher controls", "教員の操作")]]
            : []),
        ].map(([key, label]) => (
          <button
            key={key as string}
            aria-pressed={tab === key}
            onClick={() => navigate(key as string)}
          >
            {text(lang, label as { en: string; ja: string })}
            {key === "diplomacy" && offers.length > 0 && (
              <span className="badge">{offers.length}</span>
            )}
          </button>
        ))}
      </nav>
      {practice && (
        <PracticeTutorial
          lang={lang}
          country={c?.name}
          live={s.phase === "RUNNING"}
          onClose={() => setPractice(false)}
        />
      )}
      {c && needsBriefing && tab === "decisions" ? (
        <div id="country-briefing" className="briefing-stage">
          {briefReady ? (
            <CountryDossier
              country={c}
              state={s}
              lang={lang}
              briefing
              onPractice={() => setPractice(true)}
              onReady={() => {
                setAcknowledged(true);
                setForceBriefing(false);
                requestAnimationFrame(() =>
                  document
                    .getElementById("main-workspace")
                    ?.scrollIntoView({ block: "start" }),
                );
              }}
            />
          ) : (
            <p>
              {L("Opening your country briefing…", "国の概要を開いています…")}
            </p>
          )}
        </div>
      ) : (
        <div className="command-layout no-dossier">
          <section id="main-workspace" tabIndex={-1} className="main-workspace">
            {roundClosed && tab === "decisions" && (
              <WorldSituation state={s} lang={lang} standingsOnly />
            )}
            {tab === "decisions" && c && !roundClosed && (
              <>
                {results && (
                  <details className="result-panel panel">
                    <summary>
                      {L("Last decision result", "直前の行動結果")}
                    </summary>
                    <div className="panel-body">
                      <div className="section-heading">
                        <h2>
                          {outcomeChanges.size
                            ? L("Here is what changed", "変化したこと")
                            : results.command.type === "PROPOSE"
                              ? L(
                                  "Your proposal has been sent",
                                  "提案を送りました",
                                )
                              : results.command.type === "DECLINE"
                                ? L(
                                    "You declined the proposal",
                                    "提案を拒否しました",
                                  )
                                : results.command.type === "CANCEL"
                                  ? L(
                                      "Your proposal was cancelled",
                                      "提案を取り消しました",
                                    )
                                  : L("Update recorded", "操作を記録しました")}
                        </h2>
                        <button onClick={() => setResults(null)}>
                          {L("Dismiss result", "結果を閉じる")}
                        </button>
                      </div>
                      {!outcomeChanges.size &&
                        results.command.type === "PROPOSE" && (
                          <p>
                            {L(
                              "Sending did not spend actions or resources. Wait for the other team to reply.",
                              "送信時は行動や資源を消費しません。相手の返答を待ちましょう。",
                            )}
                          </p>
                        )}
                      {!outcomeChanges.size &&
                        ["DECLINE", "CANCEL"].includes(
                          results.command.type,
                        ) && (
                          <p>
                            {L(
                              "No actions or resources were spent.",
                              "行動や資源は消費していません。",
                            )}
                          </p>
                        )}
                      {Array.from(outcomeChanges.values()).map((change) => (
                        <div key={change.country}>
                          <h3>{countryName(change.country, lang)}</h3>
                          <div className="result-changes">
                            {(Object.keys(RESOURCE_INFO) as Resource[])
                              .filter(
                                (r) => change.before[r] !== change.after[r],
                              )
                              .map((r) => (
                                <p
                                  key={r}
                                  className={
                                    change.after[r] > change.before[r]
                                      ? "gain"
                                      : "loss"
                                  }
                                >
                                  {text(lang, RESOURCE_INFO[r])}:{" "}
                                  {change.before[r]} →{" "}
                                  <strong>{change.after[r]}</strong>
                                </p>
                              ))}
                          </div>
                          {change.before.used !== change.after.used && (
                            <p>
                              {L("Team actions left", "チームの残り行動")}:{" "}
                              {2 - change.before.used} → {2 - change.after.used}
                            </p>
                          )}
                          {change.before.master !== change.after.master && (
                            <p>
                              {change.after.master
                                ? L("Now occupied", "占領されました")
                                : L("Independent again", "再び独立しました")}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </details>
                )}
                {c && (
                  <>
                    <div className="team-at-a-glance">
                      <h2>{L("Your decisions", "今回の行動")}</h2>
                      <p>
                        {c.master
                          ? L(
                              "Rebuild or work toward independence.",
                              "復興または独立を目指しましょう。",
                            )
                          : text(lang, goals(c).primary)}
                      </p>
                      {(s.phase === "RUNNING" || s.phase === "PAUSED") && (
                        <p>
                          {L(
                            "Projected at round close",
                            "ラウンド終了時の見込得点",
                          )}
                          : +{projectedRoundScore(c, s)} · {c.vp}{" "}
                          {L("total points", "点（合計）")}
                        </p>
                      )}
                      <ResourceDisplay
                        country={c}
                        lang={lang}
                        showVictoryPoints={false}
                      />
                    </div>
                    {s.phase === "LOBBY" ? (
                      <button onClick={openBriefing}>
                        {L("Read the full country briefing", "国の概要を読む")}
                      </button>
                    ) : (
                      <>
                        {action && (
                          <ActionReview
                            state={s}
                            country={c}
                            lang={lang}
                            action={action}
                            target={target}
                            onTarget={setTarget}
                            onClose={() => setAction(null)}
                            onSend={send}
                            busy={
                              busy ||
                              !!pending ||
                              !connected ||
                              (s.phase === "RUNNING" && seconds === 0)
                            }
                          />
                        )}
                        <ActionCards
                          state={s}
                          country={c}
                          lang={lang}
                          disabled={
                            busy ||
                            !!pending ||
                            !connected ||
                            (s.phase === "RUNNING" && seconds === 0)
                          }
                          onChoose={(id) => {
                            setAction(id);
                            requestAnimationFrame(() =>
                              document.getElementById("action-review")?.focus(),
                            );
                          }}
                        />
                      </>
                    )}
                    <details className="team-briefing">
                      <summary>
                        {L(
                          "Country briefing and special power",
                          "国の概要・特殊能力",
                        )}
                      </summary>
                      <CountryDossier
                        country={c}
                        state={s}
                        lang={lang}
                        onPractice={() => setPractice(true)}
                      />
                    </details>
                  </>
                )}
              </>
            )}
            {tab === "diplomacy" && (
              <DispatchCenter
                state={s}
                country={c}
                lang={lang}
                onSend={send}
                busy={
                  busy ||
                  !!pending ||
                  !connected ||
                  (s.phase === "RUNNING" && seconds === 0)
                }
                selected={selectedOffer}
                read={read}
                onRead={(id) => setRead(Array.from(new Set([...read, id])))}
              />
            )}
            {tab === "world" && <WorldSituation state={s} lang={lang} />}{" "}
            {tab === "help" && (
              <HelpPanel
                lang={lang}
                onPractice={() => setPractice(true)}
                onBriefing={() => {
                  setForceBriefing(true);
                  setTab("decisions");
                }}
              />
            )}
            {tab === "teacher" && view.teacher && (
              <TeacherControls
                view={view}
                lang={lang}
                send={send}
                busy={busy}
                refresh={refresh}
              />
            )}
          </section>
        </div>
      )}
      <details className="room-settings">
        <summary>{L("Classroom settings", "教室の設定")}</summary>
        <div className="utility-bar">
          <nav aria-label={L("Language", "言語")}>
            {(["dual", "en", "ja"] as Lang[]).map((l) => (
              <button
                key={l}
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
              >
                {l === "dual"
                  ? "English / 日本語"
                  : l === "en"
                    ? "English"
                    : "日本語"}
              </button>
            ))}
          </nav>
          <span className={connected ? "connected" : "error"} role="status">
            {connected
              ? L("Connected to your classroom", "教室に接続済み")
              : L(
                  "Disconnected. Actions are paused on this device.",
                  "切断中。この端末からは行動できません。",
                )}
          </span>
          <Link href="/">
            {L("Home and team joining", "ホーム・チームへの参加")}
          </Link>
          <button onClick={refresh}>{L("Refresh", "更新")}</button>
          <button
            aria-pressed={sound}
            onClick={() => {
              if (!sound && typeof AudioContext !== "undefined") {
                audio.current ??= new AudioContext();
                void audio.current.resume();
              }
              setSound(!sound);
            }}
          >
            {sound ? L("Sound on", "通知音あり") : L("Sound off", "通知音なし")}
          </button>
        </div>
      </details>
    </main>
  );
}
