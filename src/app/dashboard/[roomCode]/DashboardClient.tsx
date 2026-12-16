"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api, ServerError } from "@/lib/client";
import { useLanguage, usePreference } from "@/lib/preferences";
import LanguagePicker from "@/components/classroom/LanguagePicker";
import {
  PHASE_NAMES,
  heldActions,
  projectedRoundScore,
  projectedPeace,
  type Command,
  type Country,
  type Event,
} from "@/lib/classroom";
import { EVENT_DECK } from "@/lib/gameEngine";
import { ORDERS_PER_ROUND } from "@/lib/rules";
import {
  countryName,
  text,
  copy,
  friendlyError,
  goals,
  readable,
  type Copy,
  type Lang,
  type ActionId,
} from "@/lib/presentation";
import {
  getNotices,
  getTeacherNotices,
  timeWarnings,
  worldEventEffect,
  worldTensionChange,
  type Notice,
} from "@/lib/notifications";
import { describeOutcome } from "@/lib/outcome";
import { unlockAudio } from "@/lib/chime";
import { cursorOf, mergeReply, type Reply } from "@/lib/sync";
import { forProjector, type RoomView } from "@/lib/view";
import CountryDossier from "@/components/classroom/CountryDossier";
import Honours from "@/components/classroom/Honours";
import PhaseSummary from "@/components/classroom/PhaseSummary";
import TeamRoles, { leads } from "@/components/classroom/TeamRoles";
import ActionCards from "@/components/classroom/ActionCards";
import ActionReview from "@/components/classroom/ActionReview";
import DispatchCenter from "@/components/classroom/DispatchCenter";
import ProjectionBoard from "@/components/classroom/ProjectionBoard";
import ProjectionSpotlight from "@/components/classroom/ProjectionSpotlight";
import HowToPlay from "@/components/classroom/HowToPlay";
import TensionMeter from "@/components/classroom/TensionMeter";
import { roundProgress } from "@/lib/progress";
import { RollReveal, actionRoll } from "@/components/classroom/RollReveal";
import DecisionResult from "@/components/classroom/DecisionResult";
import PracticeTutorial from "@/components/classroom/PracticeTutorial";
import TeacherControls, {
  JoiningCode,
} from "@/components/classroom/TeacherControls";
import ResourceDisplay from "@/components/classroom/ResourceDisplay";
import WorldSituation from "@/components/classroom/WorldSituation";
import HelpPanel from "@/components/classroom/HelpPanel";
import AlertCenter, { arrange } from "@/components/classroom/AlertCenter";
import RoundRecap from "@/components/classroom/RoundRecap";
import ScreenTour from "@/components/classroom/ScreenTour";
import { miniatures } from "@/lib/portrait";
import Capital from "@/components/classroom/Capital";
import { Explore } from "@/components/classroom/Atlas";
import {
  ActionCounter,
  Crest,
  SymbolIcon,
} from "@/components/classroom/Symbols";
function Countdown({
  deadline,
  offset,
  remaining,
}: {
  deadline: number | null;
  offset: number;
  remaining: number;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [deadline]);
  const seconds = Math.ceil(
    deadline ? Math.max(0, (deadline - now - offset) / 1000) : remaining,
  );
  return (
    <>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </>
  );
}
type Pending = {
  gameId?: string;
  deviceId?: string;
  assignment?: number;
  command: Command;
  requestId: string;
};
type Result = { events: Event[]; command: Command; requestId: string };
/** How often to ask the server for news, by phase (milliseconds). */
function pollDelay(phase?: string) {
  if (phase === "RUNNING") return 2500;
  if (phase === "FINISHED" || phase === "ARCHIVED") return 15000;
  // Lobby, debrief and pause: fast enough that a start or resume reaches
  // every student within a few seconds.
  return 3000;
}
/** The team's actions this round: spent, held by an offer, or free. */
function ActionDots({
  country: c,
  held,
  lang,
}: {
  country: Country;
  held: number;
  lang: Lang;
}) {
  const left = Math.max(0, ORDERS_PER_ROUND - c.used - held),
    L = (en: string, ja: string) => text(lang, copy(en, ja)),
    dots = Array.from({ length: ORDERS_PER_ROUND }, (_, i) =>
      i < c.used ? "spent" : i < c.used + held ? "held" : "free",
    );
  return (
    <strong className="actions-remaining">
      <span className="action-dots" aria-hidden="true">
        {dots.map((d, i) => (
          <i key={i} className={d} />
        ))}
      </span>{" "}
      {L(
        `${left} of ${ORDERS_PER_ROUND} team actions left`,
        `チームの残り行動 ${left}/${ORDERS_PER_ROUND}`,
      )}
      {held > 0 && (
        <small>
          {L(
            `${held} held by your ${held === 1 ? "offer" : "offers"}`,
            `${held}回は提案で確保中`,
          )}
        </small>
      )}
    </strong>
  );
}
export default function DashboardClient({ roomCode }: { roomCode: string }) {
  const [view, setView] = useState<RoomView | null>(null),
    [errorMessage, setError] = useState<string | Copy>(""),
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
    [results, setResults] = useState<Result | null>(null),
    [projection, setProjectionState] = useState(false),
    [howTo, setHowTo] = useState(false),
    [tourAgain, setTourAgain] = useState(false),
    [tourOnScreen, setTourOnScreen] = useState(false);
  const [rollQueue, setRollQueue] = useState<Event[]>([]);
  const dismissRoll = useCallback(
    () => setRollQueue((queue) => queue.slice(1)),
    [],
  );
  const sending = useRef(false);
  const projecting = useRef(false);
  const [restoreCount, setRestoreCount] = useState(0);
  const restoring = useRef(false);
  const actionRef = useRef(action);
  useEffect(() => {
    actionRef.current = action;
  }, [action]);
  const returnTo = useRef<{ node: HTMLElement; top: number } | null>(null);
  const nav = useRef<HTMLElement>(null);
  const hasView = !!view;
  useEffect(() => {
    const root = document.documentElement;
    const update = () =>
      root.classList.toggle("empire-hidden", document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      root.classList.remove("empire-hidden");
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  useEffect(() => {
    const bar = nav.current;
    if (!bar) return;
    const size = new ResizeObserver(() => {
      bar.parentElement?.style.setProperty(
        "--nav-gap",
        bar.offsetHeight + 12 + "px",
      );
    });
    size.observe(bar);
    return () => size.disconnect();
  }, [hasView, projection]);
  const [lang, setLang] = useLanguage(),
    [sound, setSound] = usePreference("1937-sound", false);
  const tab = selectedTab ?? (view?.teacher ? "teacher" : "decisions");
  const preferenceKey =
    (view?.gameId ?? roomCode) +
    ":" +
    (view?.country ?? "teacher") +
    ":" +
    (view?.assignment ?? 0);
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
  // The latest dismissed notices, for code that runs after an await.
  const seenRef = useRef(seen);
  useEffect(() => {
    seenRef.current = seen;
  }, [seen]);
  // The view on screen, readable from async code without re-creating callbacks.
  const viewRef = useRef<RoomView | null>(null);
  const error =
    typeof errorMessage === "string" ? errorMessage : text(lang, errorMessage);
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  // Projection view survives a reload of the teacher's browser tab.
  useEffect(() => {
    try {
      projecting.current =
        sessionStorage.getItem("1937-projection:" + roomCode) === "on";
    } catch {}
    Promise.resolve().then(() => setProjectionState(projecting.current));
  }, [roomCode]);
  function setProjection(on: boolean) {
    projecting.current = on;
    setProjectionState(on);
    try {
      if (on) sessionStorage.setItem("1937-projection:" + roomCode, "on");
      else sessionStorage.removeItem("1937-projection:" + roomCode);
    } catch {}
  }
  // Puts `next` on screen unless it is older than what is already shown (a slow
  // poll can finish after a newer command reply).
  const show = useCallback((next: RoomView) => {
    const held = viewRef.current;
    if (held && held.gameId === next.gameId && next.version < held.version)
      return false;
    const moved =
      held &&
      (held.assignment !== next.assignment || held.country !== next.country);
    if (moved) {
      setPending(null);
      setError("");
      setTab("decisions");
      try {
        sessionStorage.removeItem("pending_" + next.room);
      } catch {}
      window.scrollTo(0, 0);
    }
    if (
      held &&
      (moved ||
        held.state.round !== next.state.round ||
        held.gameId !== next.gameId ||
        leads(held) !== leads(next) ||
        (held.state.phase !== next.state.phase &&
          ["FINISHED", "BETWEEN_ROUNDS", "ARCHIVED"].includes(
            next.state.phase,
          )))
    ) {
      returnTo.current = null;
      if (
        actionRef.current &&
        held.state.round === next.state.round &&
        leads(held) !== leads(next)
      )
        setError(
          copy(
            "Leader changed. Review your choice again.",
            "リーダーが交代しました。行動をもう一度確認してください。",
          ),
        );
      if (!moved && actionRef.current && held.state.round !== next.state.round)
        setError(
          copy(
            "A new round started. Review your choices again.",
            "新しいラウンドです。行動を確認してください。",
          ),
        );
      setAction(null);
      setTarget("");
      setSelectedOffer(undefined);
      setResults(null);
      setPractice(false);
      setForceBriefing(false);
      setTourAgain(false);
      setHowTo(false);
      if (next.country && held.state.round !== next.state.round)
        setTab("decisions");
      if (
        next.state.round !== held.state.round ||
        held.state.phase !== next.state.phase
      )
        requestAnimationFrame(() => window.scrollTo(0, 0));
    }
    // Only animate new, visible decisions for this team. A restored history
    // (including a retried command) must not replay an old roll.
    if (
      !held ||
      moved ||
      held.gameId !== next.gameId ||
      held.state.round !== next.state.round ||
      next.state.phase !== "RUNNING"
    ) {
      setRollQueue([]);
    } else if (next.country) {
      const last = held.state.events.at(-1)?.sequence ?? 0;
      const fresh = next.state.events.filter(
        (e) =>
          e.sequence > last &&
          actionRoll(e) &&
          (e.actor === next.country ||
            e.battle?.defender === next.country ||
            (e.kind === "SPY_CAUGHT" &&
              e.changes?.some((change) => change.country === next.country))),
      );
      if (fresh.length) setRollQueue((q) => q.concat(fresh));
    }
    viewRef.current = next;
    setView(next);
    setNow(Date.now());
    setOffset(next.serverNow - Date.now());
    return true;
  }, []);
  const refresh = useCallback(async () => {
    try {
      const held = viewRef.current,
        projectingNow = projecting.current;
      // The cursor lets the server answer "unchanged" or send only what is new
      // instead of the whole game history on every poll.
      const reply = await api<Reply>({
        op: "state",
        room: roomCode,
        projection: projectingNow,
        ...(held && !!held.projected === projectingNow
          ? { since: cursorOf(held) }
          : {}),
      });
      // A command reply replaced the view while this poll was in flight, so
      // this answer was computed against a cursor that is no longer ours.
      if (viewRef.current !== held || projectingNow !== projecting.current)
        return viewRef.current?.state.phase;
      let merged = mergeReply(held, reply);
      if (merged.kind === "resync") {
        const full = await api<RoomView>({
          op: "state",
          room: roomCode,
          projection: projectingNow,
        });
        if (viewRef.current !== held || projectingNow !== projecting.current)
          return viewRef.current?.state.phase;
        merged = { kind: "view", view: full };
      }
      if (restoring.current && merged.kind === "view") {
        setRestoreCount((n) => n + 1);
      }
      restoring.current = false;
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
      restoring.current = true;
      setConnected(false);
      if (e instanceof ServerError && e.message.startsWith("Join this room")) {
        viewRef.current = null;
        setView(null);
        setPending(null);
        try {
          sessionStorage.removeItem("pending_" + roomCode);
        } catch {}
      }
      setError(friendlyError(e, lang));
    }
  }, [roomCode, lang, show]);
  const gameId = view?.gameId;
  const listening = useRef(false);
  useEffect(() => {
    if (!gameId) return;
    let stopped = false;
    let unsubscribe: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout>;
    // Coalesce a burst of changes and fetch each viewer's authorized delta.
    // If a concurrent command won the race, check the version again.
    let requested = 0;
    let fetching = false;
    async function catchUp() {
      if (stopped || fetching) return;
      fetching = true;
      const phase = await refresh();
      fetching = false;
      if (stopped) return;
      if (!phase) listening.current = false;
      else if (viewRef.current && viewRef.current.version < requested)
        timer = setTimeout(catchUp, 200);
    }
    import("@/lib/roomListener")
      .then(({ watchRoom }) => {
        if (stopped) return;
        unsubscribe = watchRoom(gameId, (version) => {
          if (stopped) return;
          listening.current = version !== null;
          if (version === null || version > (viewRef.current?.version ?? -1)) {
            requested = version ?? 0;
            clearTimeout(timer);
            timer = setTimeout(catchUp, 100);
          }
        });
      })
      .catch(() => {
        if (!stopped) listening.current = false;
      });
    return () => {
      stopped = true;
      listening.current = false;
      clearTimeout(timer);
      unsubscribe?.();
    };
  }, [gameId, refresh]);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const phase = await refresh();
      if (!stopped)
        timer = setTimeout(
          poll,
          phase && listening.current ? 30000 : pollDelay(phase),
        );
    }
    poll();
    // A phone that was locked, or a laptop back online, catches up at once.
    const wake = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [refresh, view?.state.phase, projection]);
  useEffect(() => {
    const deadline = view?.state.deadline;
    if (!deadline) return;
    const left = deadline - offset - Date.now();
    const timers = [60000, 15000, 0]
      .filter((t) => left >= t)
      .map((t) =>
        setTimeout(
          () => {
            setNow(Date.now());
            if (!t) void refresh();
          },
          left - t + 30,
        ),
      );
    return () => timers.forEach(clearTimeout);
  }, [view?.state.deadline, offset, refresh]);
  useEffect(() => {
    if (!view) return;
    Promise.resolve().then(() => {
      try {
        const saved = sessionStorage.getItem("pending_" + roomCode);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (
            parsed.command &&
            parsed.gameId === view.gameId &&
            parsed.deviceId === view.deviceId &&
            parsed.assignment === view.assignment &&
            typeof parsed.requestId === "string"
          )
            setPending(parsed);
        }
      } catch {}
    });
  }, [roomCode, view]);
  const baseNotices = useMemo(
    () =>
      !view
        ? []
        : view.country
          ? getNotices(view.state, view.country, lang)
          : view.teacher
            ? getTeacherNotices(view.state, lang)
            : [],
    [view, lang],
  );
  async function send(command: Command, retryId?: string) {
    if (practice) {
      setError(
        copy(
          "Close practice before making a real decision.",
          "本番の行動をするには練習を閉じてください。",
        ),
      );
      return;
    }
    if (pending && !retryId) {
      setError(
        copy(
          "Resolve your pending request first.",
          "保留中の操作を先に確認してください。",
        ),
      );
      return;
    }
    if (sending.current || !view) return;
    sending.current = true;
    setBusy(true);
    setError("");
    setResults(null);
    const request = {
      gameId: view.gameId,
      deviceId: view.deviceId,
      assignment: view.assignment,
      command: { ...command, round: command.round ?? view?.state.round },
      requestId: retryId ?? crypto.randomUUID(),
    };
    setPending(request);
    try {
      sessionStorage.setItem("pending_" + roomCode, JSON.stringify(request));
    } catch {}
    let shown = false;
    try {
      const reply = await api<Partial<RoomView> & { events?: Event[] }>({
        op: "command",
        projection: projecting.current,
        room: roomCode,
        ...request,
      });
      setPending(null);
      try {
        sessionStorage.removeItem("pending_" + roomCode);
      } catch {}
      if (viewRef.current?.assignment !== view.assignment) return;
      const events = reply.events ?? [];
      setResults({
        events,
        command: request.command,
        requestId: request.requestId,
      });
      // This device made these events: its teammates get a card, it does not.
      const own = events.map((e) => "team:" + e.sequence);
      if (own.length)
        setSeen(Array.from(new Set([...seenRef.current, ...own])));
      if (command.type === "PROPOSE" || command.type === "ORDER")
        setAction(null);
      // The reply already holds the current room, so skip the extra fetch.
      // Older replies must never roll a newer poll back.
      if (reply.state) shown = show(reply as RoomView);
      if (shown && view.country && reply.state?.phase === "RUNNING")
        requestAnimationFrame(() =>
          document
            .querySelector(
              miniatures
                ? ".empire-scene, .decision-result"
                : ".decision-result",
            )
            ?.scrollIntoView({ block: "start" }),
        );
    } catch (e) {
      if (e instanceof ServerError) {
        setPending(null);
        try {
          sessionStorage.removeItem("pending_" + roomCode);
        } catch {}
        if (e.view) shown = show(e.view);
      }
      setError(friendlyError(e, lang));
    } finally {
      if (!shown) await refresh();
      sending.current = false;
      setBusy(false);
    }
  }
  function rememberDecision(next: string) {
    if (tab !== "decisions" || next !== "diplomacy") return;
    const node = document.getElementById(
      action ? "action-review" : "main-workspace",
    );
    if (node)
      returnTo.current = { node, top: node.getBoundingClientRect().top };
  }
  function navigate(next: string) {
    rememberDecision(next);
    setTab(next);
    requestAnimationFrame(() => {
      const saved = returnTo.current;
      if (next === "decisions" && saved?.node.isConnected) {
        returnTo.current = null;
        saved.node.focus({ preventScroll: true });
        const top = Math.max(
          (nav.current?.offsetHeight ?? 0) + 12,
          Math.min(saved.top, window.innerHeight / 2),
        );
        window.scrollBy(0, saved.node.getBoundingClientRect().top - top);
        return;
      }
      const panel = document.getElementById(
        next === "decisions" && action ? "action-review" : "main-workspace",
      );
      panel?.focus({ preventScroll: true });
      panel?.scrollIntoView({ block: "start" });
    });
  }
  function openBriefing() {
    if (view?.state.phase === "LOBBY") setAcknowledged(false);
    else setForceBriefing(true);
    setTab("decisions");
    requestAnimationFrame(() =>
      document
        .getElementById("country-briefing")
        ?.scrollIntoView({ block: "start" }),
    );
  }
  function closeRoundEarly() {
    if (
      confirm(
        L(
          view?.state.proposals.some((p) => p.status === "PENDING")
            ? "Unanswered offers will expire. Close this round?"
            : "Close and score this round now?",
          view?.state.proposals.some((p) => p.status === "PENDING")
            ? "未回答の提案は期限切れになります。終了しますか？"
            : "ラウンドを終了して採点しますか？",
        ),
      )
    )
      send({ type: "CLOSE" });
  }
  function dismiss(notice: Notice) {
    if (notice.kind === "result") setResults(null);
    else setSeen(Array.from(new Set([...seen, notice.id])));
  }
  function follow(notice: Notice) {
    if (notice.kind === "result") return setResults(null);
    setRead(Array.from(new Set([...read, notice.id])));
    if (notice.action === "close-round") return closeRoundEarly();
    const next =
      notice.action === "offer" || notice.action === "diplomacy"
        ? "diplomacy"
        : notice.action === "world"
          ? "world"
          : "decisions";
    rememberDecision(next);
    setTab(next);
    setSelectedOffer(notice.proposalId);
    requestAnimationFrame(() => {
      const el = document.getElementById(
        notice.proposalId && next === "diplomacy"
          ? "dispatch-" + notice.proposalId
          : notice.action === "recap"
            ? "round-recap"
            : "main-workspace",
      );
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "start" });
    });
  }
  function propose(kind: "TRADE" | "ALLIANCE") {
    returnTo.current = null;
    setTarget("");
    setAction(kind);
    setTab("decisions");
    requestAnimationFrame(() =>
      document.getElementById("action-review")?.focus(),
    );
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
          <button onClick={refresh}>{L("Reconnect", "再接続")}</button>{" "}
          <Link href={"/?room=" + roomCode}>
            {L("Classroom entrance", "教室に戻る")}
          </Link>
        </section>
      </main>
    );
  const s = view.state,
    c = s.countries.find((c) => c.name === view.country),
    open = s.phase === "RUNNING" || s.phase === "PAUSED",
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
  const event = EVENT_DECK.find((e) => e.code === s.event);
  const needsBriefing = !!c && forceBriefing;
  const lastSummary = s.summaries.at(-1),
    progress = roundProgress(s);
  const roundClosed = ["BETWEEN_ROUNDS", "FINISHED", "ARCHIVED"].includes(
    s.phase,
  );
  const clock = (
    <Countdown
      key={s.deadline ?? "paused"}
      deadline={s.deadline}
      offset={offset}
      remaining={s.remaining}
    />
  );
  const viewer = !!c && !leads(view);
  const autoBreak = s.automatic && s.phase === "BETWEEN_ROUNDS";
  const summary = (
    <PhaseSummary state={s} lang={lang} clock={clock} country={c?.name} />
  );
  const worldEvent =
    event && text(lang, readable(copy(event.desc_en, event.desc_ja)));
  const timerClass =
    "timer" +
    (s.phase === "RUNNING" && seconds <= 60 ? " urgent" : "") +
    (s.phase === "RUNNING" && seconds <= 15 ? " critical" : "") +
    (s.phase === "PAUSED" ? " paused" : "");
  // Every card this viewer has not dismissed: this device's own result first.
  const outcome =
    results && c && results.command.round === s.round
      ? describeOutcome(
          results.command,
          results.events,
          c.name,
          lang,
          s.proposals,
        )
      : null;
  const resultNotice: Notice[] =
    outcome && results
      ? [
          {
            id: "result:" + results.requestId,
            kind: "result",
            tone: outcome.tone,
            icon: outcome.icon,
            spotlight: false,
            title: outcome.title,
            headline: outcome.headline,
            message: "",
            lines: outcome.lines,
          },
        ]
      : [];
  const notices = [
    ...(!roundClosed && !miniatures ? resultNotice : []),
    ...(seenReady && readReady
      ? [
          ...timeWarnings(s, seconds, lang),
          ...baseNotices
            .filter(
              (n) =>
                !(
                  miniatures &&
                  c &&
                  (tab === "decisions" || tab === "diplomacy") &&
                  (n.kind === "reply" || n.kind === "team")
                ) &&
                n.kind !== "news" &&
                n.kind !== "round" &&
                !roundClosed,
            )
            .map((n) => ({ ...n, spotlight: false })),
        ].filter((n) => !seen.includes(n.id) && !read.includes(n.id))
      : []),
  ];
  const waitingSpotlights = arrange(notices).spotlights.length > 0;
  // The tour is opt-in so no one loses their first timed decision.
  const showTour =
    !!c &&
    tab === "decisions" &&
    !needsBriefing &&
    !practice &&
    (tourOnScreen || !waitingSpotlights) &&
    tourAgain;
  const startLabel =
    s.phase === "LOBBY"
      ? L("Start first round", "最初のラウンドを開始")
      : L(`Start round ${s.round + 1}`, `ラウンド${s.round + 1}を開始`);
  if (projection) {
    const publicView = forProjector(view),
      publicState = publicView.state;
    return (
      <main
        className={
          "command-room projected" +
          (miniatures && open ? " atlas-projection" : "")
        }
        lang={lang}
      >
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
            <p>
              {L(
                "Scan together. Enter your nickname and pick a country. The first to join leads.",
                "全員同じQRから名前を入力して国を選びます。最初の人がリーダーです。",
              )}
            </p>
            <JoiningCode room={roomCode} lang={lang} showQr={!s.locked} />
            <p>
              {view.teams.length} {L("country teams joined", "か国が参加済み")}{" "}
              · {publicView.studentCount} {L("students", "人")}
            </p>
            <p>
              {L(
                "Most points wins. Keep tension below 10 to succeed together.",
                "最高得点で優勝。全員で緊張度を10未満に保てばクラスも成功です。",
              )}
            </p>
            <button className="primary" onClick={() => setHowTo(true)}>
              {L("How to play", "遊び方")}
            </button>
          </section>
        ) : (
          <>
            {!roundClosed && (
              <section className="panel panel-body projection-phase">
                <h2>
                  {L("Round", "ラウンド")} {s.round} / {s.totalRounds}
                  {s.round >= s.totalRounds && (
                    <span className="final-badge">
                      {" "}
                      · {L("Final round", "最終ラウンド")}
                    </span>
                  )}
                </h2>
                <p
                  className={timerClass}
                  aria-label={L("Time remaining", "残り時間")}
                >
                  <SymbolIcon id="timer" /> {clock}
                </p>
                {miniatures && (
                  <b className="map-tension">
                    <SymbolIcon id="tension" /> {L("Tension", "緊張度")}{" "}
                    {s.tension}/10{" "}
                    {s.generalWar && L("General war", "全面戦争")}
                  </b>
                )}
                {s.phase === "PAUSED" && (
                  <p className="paused-label">{L("Paused", "一時停止中")}</p>
                )}
              </section>
            )}
            {roundClosed && (
              <section className="panel panel-body projection-phase">
                <h2>
                  {s.phase === "BETWEEN_ROUNDS"
                    ? L("Round recap", "ラウンドの振り返り")
                    : L("Final results", "最終結果")}
                </h2>
                {summary}
                <WorldSituation state={s} lang={lang} standingsOnly />
                {s.phase !== "BETWEEN_ROUNDS" && (
                  <Honours state={s} lang={lang} />
                )}
              </section>
            )}
            {(s.phase === "RUNNING" ||
              (miniatures && s.phase === "PAUSED")) && (
              <ProjectionSpotlight
                key={s.round + ":" + restoreCount}
                state={publicState}
                lang={lang}
              />
            )}
            <ProjectionBoard
              view={publicView}
              lang={lang}
              hideStandings={roundClosed}
            />
          </>
        )}
        {view.teacher &&
          (pending || error || !["FINISHED", "ARCHIVED"].includes(s.phase)) && (
            <nav
              className="projector-controls"
              aria-label={L("Round controls", "ラウンドの操作")}
            >
              {error && (
                <span className="error" role="alert">
                  {error}
                </span>
              )}
              {s.phase === "LOBBY" && (
                <button onClick={() => setHowTo(true)}>
                  {L("How to play", "遊び方")}
                </button>
              )}
              {pending && !busy && (
                <button
                  onClick={() => send(pending.command, pending.requestId)}
                >
                  {L("Retry pending request", "保留中の操作を再試行")}
                </button>
              )}
              {autoBreak && (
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
              {(s.phase === "LOBBY" ||
                (!autoBreak && s.phase === "BETWEEN_ROUNDS")) && (
                <button
                  disabled={busy || view.teams.length < 2}
                  onClick={() => send({ type: "START" })}
                >
                  ▶ {startLabel}
                </button>
              )}
              {s.phase === "RUNNING" && (
                <button disabled={busy} onClick={() => send({ type: "PAUSE" })}>
                  ❚❚ {L("Pause", "一時停止")}
                </button>
              )}
              {s.phase === "PAUSED" && (
                <button
                  disabled={busy}
                  onClick={() => send({ type: "RESUME" })}
                >
                  ▶ {L("Resume", "再開")}
                </button>
              )}
              {open && (
                <button disabled={busy} onClick={closeRoundEarly}>
                  ■ {L("End round now", "今すぐ終了")}
                </button>
              )}
            </nav>
          )}

        {howTo && <HowToPlay lang={lang} onClose={() => setHowTo(false)} />}
      </main>
    );
  }
  const reviewing = !!(
    action &&
    c &&
    open &&
    tab === "decisions" &&
    !needsBriefing
  );
  const alerts = (
    <AlertCenter
      notices={notices}
      lang={lang}
      hold={practice || showTour}
      sound={sound}
      onAction={follow}
      onDismiss={dismiss}
      error={error}
      onClearError={() => setError("")}
    />
  );
  function choose(id: ActionId, partner?: string) {
    setTarget(partner ?? "");
    setAction(id);
    requestAnimationFrame(() => {
      const el = document.getElementById("action-review");
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "start" });
    });
  }
  const empire = miniatures && !!c && open;
  const effect = c ? worldEventEffect(s, c.name, lang) : [];
  return (
    <main
      data-language={lang}
      className={"command-room" + (empire ? " empire" : "")}
      lang={lang}
    >
      {c && rollQueue[0] && (
        <aside className="live-roll">
          <RollReveal
            key={rollQueue[0].sequence}
            event={rollQueue[0]}
            animate
            lang={lang}
            onClose={dismissRoll}
          />
        </aside>
      )}
      <header className="command-header">
        <div>
          {empire && <h2 className="empire-room">{view.title}</h2>}
          <h1>
            {empire && c ? (
              <>
                <Crest name={c.name} />
                {countryName(c.name, lang)}
              </>
            ) : (
              view.title
            )}
          </h1>
          <p>
            {c
              ? countryName(c.name, lang)
              : L("Teacher workspace", "教員ワークスペース")}{" "}
            {s.round > 0 && (
              <>
                · {L("Round", "ラウンド")} {s.round} / {s.totalRounds}
              </>
            )}
            {/* While the clock runs it already says the round is on. */}
            {s.phase !== "RUNNING" && " · " + text(lang, PHASE_NAMES[s.phase])}
            {open && s.round >= s.totalRounds && (
              <strong className="final-badge">
                {" "}
                · {L("Final round", "最終ラウンド")}
              </strong>
            )}
          </p>
        </div>
        <div className="header-status" data-playing={!!c && open}>
          <div data-tour="clock">
            {!c && open && (
              <div
                className={timerClass}
                aria-label={L("Time remaining", "残り時間")}
              >
                <SymbolIcon id="timer" /> {clock}
              </div>
            )}
            {c && open ? (
              <ActionDots
                country={c}
                held={heldActions(s, c.name)}
                lang={lang}
              />
            ) : (
              <strong className="actions-remaining">
                {!c && progress.open
                  ? L(
                      `${progress.done} of ${progress.total} teams finished`,
                      `${progress.total}チーム中${progress.done}チームが完了`,
                    )
                  : !c
                    ? L("Classroom controls", "教室の進行")
                    : s.phase === "LOBBY"
                      ? L(
                          "Waiting for your teacher to start round 1",
                          "教員がラウンド1を始めるのを待っています",
                        )
                      : s.phase === "BETWEEN_ROUNDS"
                        ? L(
                            `Waiting for round ${s.round + 1}`,
                            `ラウンド${s.round + 1}の開始待ち`,
                          )
                        : L("Game over", "ゲーム終了")}
              </strong>
            )}
          </div>
          {s.phase !== "LOBBY" && (
            <div data-tour="tension" data-war={s.generalWar}>
              <TensionMeter
                tension={s.tension}
                generalWar={s.generalWar}
                lang={lang}
              />
            </div>
          )}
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
      {c && !empire && !["FINISHED", "ARCHIVED"].includes(s.phase) && (
        <TeamRoles view={view} lang={lang} refresh={refresh} />
      )}
      {!reviewing && alerts}
      {pending && !busy && (
        <aside className="notice">
          <p>
            {L(
              "Your request is awaiting confirmation. A retry will never spend your action twice.",
              "操作の結果を確認中です。再試行しても行動を二重に消費しません。",
            )}
          </p>
          <button
            disabled={busy}
            onClick={() => send(pending.command, pending.requestId)}
          >
            {L("Retry pending request", "保留中の操作を再試行")}
          </button>
        </aside>
      )}
      {busy && c && (
        <p className="em-sending" role="status">
          {L("Sending…", "送信中…")}
        </p>
      )}
      {s.phase === "PAUSED" && (
        <aside className="paused-banner" role="status">
          <strong>
            {L("Paused by your teacher", "教員が一時停止しています")}
          </strong>{" "}
          {L(
            "The clock has stopped. You can act again when the round resumes.",
            "時計は止まっています。再開すると行動できます。",
          )}
        </aside>
      )}
      {view.teacher && s.phase === "LOBBY" && (
        <aside className="phase-banner">
          <strong>
            {L(
              "Open the student roster to check practice progress.",
              "名簿で練習の進み具合を確認してください。",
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
              ? L("Round recap", "ラウンドを振り返りましょう")
              : L("Final results", "最終結果")}
          </h2>
          {summary}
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
      {event && open && (
        <section
          className="event-ribbon round-event"
          data-tour="event"
          aria-label={L("World event", "世界の出来事")}
        >
          <div>
            <span className="eyebrow">
              <SymbolIcon id="world" /> {L("World event", "世界の出来事")} ·{" "}
              {L("Round", "ラウンド")} {s.round}
            </span>
            <h2 className="event-name">{L(event.name_en, event.name_ja)}</h2>
          </div>
          <details open={!empire}>
            <summary>{L("Effects", "効果")}</summary>
            <p className="event-desc">{worldEvent}</p>
            {s.usedEvents && (
              <p>
                {L(
                  "One shared event per round. All 10 appear before the deck resets.",
                  "毎回、全チーム共通の出来事を1枚引きます。全10枚が出るまで重複しません。",
                )}
              </p>
            )}
            {worldTensionChange(s, lang).map((line) => (
              <p key={line}>
                <SymbolIcon id="tension" /> {line}
              </p>
            ))}
            {c && (
              <p className="event-effect">
                <strong>{L("Your country", "自国")}:</strong>{" "}
                {effect.length
                  ? effect.join(" · ")
                  : L("no change", "変化なし")}
              </p>
            )}
          </details>
        </section>
      )}
      <nav
        ref={nav}
        className={
          "room-navigation" + (c && s.phase === "LOBBY" ? " practice-nav" : "")
        }
        aria-label={L("Classroom navigation", "教室のナビゲーション")}
      >
        {c && open && (
          <div className="status-rail" data-tour="clock">
            <span>
              {L("Round", "回")} {s.round}/{s.totalRounds}
            </span>
            <strong
              aria-label={L("Time remaining", "残り時間")}
              className={timerClass}
            >
              {s.phase === "PAUSED" ? L("Paused", "一時停止") : clock}
            </strong>
            <span>
              {!viewer && <SymbolIcon id="leader" />}{" "}
              {viewer ? L("Teammate", "メンバー") : L("Leader", "リーダー")}
            </span>
            {empire ? (
              <ActionCounter
                used={c.used}
                held={heldActions(s, c.name)}
                lang={lang}
              />
            ) : (
              <span>
                {L("Actions", "行動")}{" "}
                {Math.max(
                  0,
                  ORDERS_PER_ROUND - c.used - heldActions(s, c.name),
                )}
                /{ORDERS_PER_ROUND}
              </span>
            )}
          </div>
        )}
        {(
          [
            ...(c
              ? [
                  ["decisions", copy("Decisions", "行動"), "goal"] as const,
                  ["diplomacy", copy("Diplomacy", "外交"), "offers"] as const,
                ]
              : []),
            ["world", copy("World", "情勢"), "world"] as const,
            ["help", copy("Help", "ヘルプ"), "help"] as const,
            ...(view.teacher
              ? [
                  [
                    "teacher",
                    copy("Teacher controls", "教員の操作"),
                    "leader",
                  ] as const,
                ]
              : []),
          ] as const
        ).map(([key, label, icon]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            data-tour={key === "diplomacy" ? "diplomacy" : undefined}
            onClick={() => navigate(key)}
          >
            <SymbolIcon id={icon} /> {text(lang, label)}
            {key === "diplomacy" && offers.length > 0 && (
              <span className="badge">{offers.length}</span>
            )}
          </button>
        ))}
      </nav>
      {c && s.phase === "LOBBY" && tab === "decisions" && !needsBriefing && (
        <div className="lobby-intro" key={"intro:" + preferenceKey}>
          <details
            id="country-briefing"
            className="team-briefing"
            open={!acknowledged}
            onToggle={(event) => {
              if (briefReady) setAcknowledged(!event.currentTarget.open);
            }}
          >
            <summary>
              <SymbolIcon id="SPECIAL" />{" "}
              {L("Briefing & power", "国の概要・特殊能力")}
            </summary>
            <CountryDossier
              country={c}
              state={s}
              lang={lang}
              briefing
              onReady={() => {
                setAcknowledged(true);
                requestAnimationFrame(() => {
                  const practice = document.getElementById("solo-practice");
                  practice?.focus({ preventScroll: true });
                  practice?.scrollIntoView({ block: "start" });
                });
              }}
            />
          </details>
          <div id="solo-practice" tabIndex={-1}>
            <PracticeTutorial
              inline
              country={c.name}
              lang={lang}
              done={
                view.devices?.find((d) => d.id === view.deviceId)?.practiceDone
              }
              onFinish={async () => {
                await api({
                  op: "practice",
                  room: roomCode,
                  assignment: view.assignment,
                });
                await refresh();
              }}
            />
          </div>
        </div>
      )}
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
        <div className="command-layout no-dossier" key={preferenceKey}>
          <section id="main-workspace" tabIndex={-1} className="main-workspace">
            {open &&
              c &&
              ((!empire && tab === "decisions") || tab === "diplomacy") && (
                <DecisionResult state={s} country={c.name} lang={lang} />
              )}
            {roundClosed && tab === "decisions" && (
              <>
                {c &&
                  miniatures &&
                  s.proposals.some(
                    (p) =>
                      p.round === s.round &&
                      p.status === "EXPIRED" &&
                      (p.from === c.name || p.to === c.name),
                  ) && (
                    <p className="em-expired">
                      {L("Expired", "期限切れ")} ·{" "}
                      {s.proposals
                        .filter(
                          (p) =>
                            p.round === s.round &&
                            p.status === "EXPIRED" &&
                            (p.from === c.name || p.to === c.name),
                        )
                        .map((p) =>
                          countryName(p.from === c.name ? p.to : p.from, lang),
                        )
                        .join(" · ")}
                    </p>
                  )}
                {c && <RoundRecap state={s} country={c.name} lang={lang} />}
                <WorldSituation state={s} lang={lang} standingsOnly />
                {s.phase !== "BETWEEN_ROUNDS" && (
                  <Honours state={s} lang={lang} />
                )}
              </>
            )}
            {c && !roundClosed && s.phase !== "LOBBY" && (
              <div hidden={tab !== "decisions"} key={s.round}>
                {empire ? (
                  <>
                    <div className="empire-scene">
                      <Capital
                        key={"city:" + restoreCount}
                        country={c}
                        state={s}
                        lang={lang}
                      />
                      <Explore
                        key={"map:" + restoreCount}
                        state={s}
                        lang={lang}
                        country={c}
                        choose={choose}
                        offers={() => navigate("diplomacy")}
                        disabled={
                          busy ||
                          !!pending ||
                          !connected ||
                          (s.phase === "RUNNING" && seconds === 0)
                        }
                      />
                    </div>
                    {tab === "decisions" && (
                      <DecisionResult state={s} country={c.name} lang={lang} />
                    )}
                  </>
                ) : (
                  <div className="team-at-a-glance">
                    <h2>{L("Your decisions", "今回の行動")}</h2>
                    <p>
                      {c.master
                        ? L(
                            "Rebuild, work towards independence, or offer a trade.",
                            "復興、独立に向けた行動、または貿易の提案ができます。",
                          )
                        : text(lang, goals(c).primary)}
                    </p>
                    {open && (
                      <p className="point-preview">
                        {L("Estimate", "予想")}: +{projectedRoundScore(c, s)}{" "}
                        {projectedPeace(c, s) > 0 && (
                          <span>
                            ({L("incl. peace", "平和分")} +
                            {projectedPeace(c, s)})
                          </span>
                        )}{" "}
                        · {c.vp} {L("total", "点")}
                      </p>
                    )}
                    <ResourceDisplay
                      country={c}
                      lang={lang}
                      showVictoryPoints={false}
                    />
                  </div>
                )}

                {action && (
                  <ActionReview
                    state={s}
                    country={c}
                    lang={lang}
                    action={action}
                    viewer={viewer}
                    leader={
                      view.devices?.find(
                        (d) => d.country === c.name && d.leader,
                      )?.nickname ?? undefined
                    }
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
                {reviewing && alerts}
                <ActionCards
                  onOffer={(id) => {
                    rememberDecision("diplomacy");
                    setSelectedOffer(id);
                    setTab("diplomacy");
                    requestAnimationFrame(() =>
                      document.getElementById("dispatch-" + id)?.focus(),
                    );
                  }}
                  state={s}
                  country={c}
                  lang={lang}
                  disabled={
                    busy ||
                    !!pending ||
                    !connected ||
                    (s.phase === "RUNNING" && seconds === 0)
                  }
                  onChoose={choose}
                />
                {open && lastSummary && (
                  <details className="team-briefing">
                    <summary>
                      <SymbolIcon id="vp" /> {L("Last round", "前のラウンド")}
                    </summary>
                    <RoundRecap state={s} country={c.name} lang={lang} />
                  </details>
                )}
                {open && (
                  <details className="team-briefing">
                    <summary>
                      <SymbolIcon id="medal" /> {L("Medals", "メダル")}
                    </summary>
                    <Honours state={s} lang={lang} />
                  </details>
                )}
                <details className="team-briefing">
                  <summary>
                    <SymbolIcon id="SPECIAL" />{" "}
                    {L("Briefing & power", "国の概要・特殊能力")}
                  </summary>
                  <CountryDossier
                    country={c}
                    state={s}
                    lang={lang}
                    onPractice={() => setPractice(true)}
                  />
                </details>
              </div>
            )}
            {tab === "diplomacy" && (
              <>
                {action && (
                  <button onClick={() => navigate("decisions")}>
                    {L("Back to my choice", "選択中の行動に戻る")}
                  </button>
                )}
                <DispatchCenter
                  state={s}
                  country={c}
                  lang={lang}
                  onSend={send}
                  onPropose={c && open ? propose : undefined}
                  busy={
                    busy ||
                    !!pending ||
                    !connected ||
                    (s.phase === "RUNNING" && seconds === 0)
                  }
                  selected={selectedOffer}
                  viewer={viewer}
                  read={read}
                  onRead={(id) => setRead(Array.from(new Set([...read, id])))}
                />
              </>
            )}
            {tab === "world" && <WorldSituation state={s} lang={lang} />}
            {tab === "help" && (
              <HelpPanel
                lang={lang}
                onPractice={() => setPractice(true)}
                onBriefing={c ? openBriefing : undefined}
                onTour={
                  c
                    ? () => {
                        setTab("decisions");
                        setTourAgain(true);
                      }
                    : undefined
                }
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
      {empire && <TeamRoles view={view} lang={lang} refresh={refresh} />}
      {showTour && (
        <ScreenTour
          lang={lang}
          onShown={setTourOnScreen}
          onDone={() => {
            setTourAgain(false);
          }}
        />
      )}
      <details className="room-settings">
        <summary>{L("Classroom settings", "教室の設定")}</summary>
        <div className="utility-bar">
          <LanguagePicker lang={lang} onChange={setLang} />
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
              if (!sound) unlockAudio();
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
