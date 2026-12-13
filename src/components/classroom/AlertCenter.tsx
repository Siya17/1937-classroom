"use client";
import { SymbolIcon, type SymbolId } from "./Symbols";
import { useEffect, useRef } from "react";
import type { Notice } from "@/lib/notifications";
import { chime, unlockAudio } from "@/lib/chime";
import { copy, text, type Lang } from "@/lib/presentation";

/** The most centre cards queued at once; older ones become corner cards. */
const MAX_SPOTLIGHTS = 3;

export function actionLabel(notice: Notice, lang: Lang) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  switch (notice.action) {
    case "offer":
      return L("Review offer", "提案を確認");
    case "recap":
      return L("See your round recap", "ラウンドの振り返りを見る");
    case "close-round":
      return L("End the round now", "今すぐラウンドを終了");
    case "diplomacy":
      return L("Open diplomacy", "外交を開く");
    case "world":
    case "decisions":
      return L("View update", "連絡を確認");
    default:
      return null;
  }
}

function NoticeIcon({ notice }: { notice: Notice }) {
  const items: Record<string, SymbolId> = {
    "✉": "offers",
    "⏱": "timer",
    "◉": "world",
    "⚔": "WAR",
    "◎": "SPY",
    "✦": "vp",
    "★": "medal",
    "▲": "tension",
    "✎": "dip",
  };
  const id =
    notice.kind === "offer" || notice.kind === "reply"
      ? "offers"
      : items[notice.icon];
  return id ? <SymbolIcon id={id} /> : notice.icon;
}

/** One corner card. Also used, without buttons, inside the practice. */
export function NoticeCard({
  notice,
  lang,
  onAction,
  onDismiss,
}: {
  notice: Notice;
  lang: Lang;
  onAction?: (n: Notice) => void;
  onDismiss?: (n: Notice) => void;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    label = actionLabel(notice, lang);
  return (
    <article
      className={`notification-card notification-${notice.kind} tone-${notice.tone}`}
    >
      <div className="notice-head">
        <span className="notice-icon" aria-hidden="true">
          <NoticeIcon notice={notice} />
        </span>
        <strong>{notice.title}</strong>
      </div>
      <p>
        {notice.headline && <b>{notice.headline}</b>}
        {notice.headline && notice.message && <br />}
        {notice.message}
      </p>
      {!!notice.lines?.length && (
        <ul className="notice-lines">
          {notice.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {(onAction || onDismiss) && (
        <div className="notification-actions">
          {label && onAction && (
            <button onClick={() => onAction(notice)}>{label}</button>
          )}
          {onDismiss && (
            <button
              onClick={() => onDismiss(notice)}
              aria-label={L("Dismiss", "閉じる") + " · " + notice.title}
            >
              {L("Dismiss", "閉じる")}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

/**
 * Puts the big moments in the centre: this device's own result first, then
 * the round's news, then the rest oldest first. At most a few are queued; the
 * oldest of the rest become corner cards, never the result or the news.
 */
export function arrange(notices: Notice[]) {
  const order = (n: Notice) =>
    n.kind === "result" ? -2 : n.kind === "news" ? -1 : (n.sequence ?? 0);
  const big = notices
    .filter((n) => n.spotlight)
    .sort((a, b) => order(a) - order(b));
  const first = big.filter((n) => n.kind === "result" || n.kind === "news"),
    rest = big.filter((n) => !first.includes(n)),
    room = Math.max(0, MAX_SPOTLIGHTS - first.length),
    kept = room ? rest.slice(-room) : [],
    demoted = rest.filter((n) => !kept.includes(n)).map((n) => n.id);
  return {
    spotlights: [...first, ...kept],
    toasts: notices.filter((n) => !n.spotlight || demoted.includes(n.id)),
  };
}

/**
 * Every update a viewer has not dismissed yet: big moments as a centre card
 * that dims the page and waits for a tap, the rest as corner cards. Plays a
 * sound and shows an unread count in the tab title while the tab is hidden.
 */
export default function AlertCenter({
  notices,
  lang,
  hold = false,
  sound,
  onAction,
  onDismiss,
  error,
  onClearError,
}: {
  notices: Notice[];
  lang: Lang;
  /** Keeps centre cards back while the practice or the screen tour is open. */
  hold?: boolean;
  sound: boolean;
  onAction: (n: Notice) => void;
  onDismiss: (n: Notice) => void;
  error?: string;
  onClearError?: () => void;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    { spotlights, toasts } = arrange(notices),
    current = hold ? undefined : spotlights[0],
    dialog = useRef<HTMLDialogElement>(null),
    announced = useRef(new Set<string>());
  // Centre card: a modal dialog, so the page behind it waits for the tap.
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (current && !d.open) {
      try {
        d.showModal();
      } catch {}
    }
    if (!current && d.open) d.close();
  }, [current]);
  // After a reload, sound needs one click or key press to start again.
  useEffect(() => {
    if (!sound) return;
    const wake = () => unlockAudio();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [sound]);
  // A held centre card chimes when it is shown, not while it waits.
  useEffect(() => {
    const waiting = new Set(
      hold ? arrange(notices).spotlights.map((n) => n.id) : [],
    );
    const fresh = notices.filter(
      (n) => !announced.current.has(n.id) && !waiting.has(n.id),
    );
    fresh.forEach((n) => announced.current.add(n.id));
    if (fresh.length && sound) chime(fresh.some((n) => n.spotlight));
  }, [notices, sound, hold]);
  // "(2) Title" while the tab is in the background.
  const count = notices.length;
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, "");
    const update = () => {
      document.title = document.hidden && count ? `(${count}) ${base}` : base;
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      document.title = base;
    };
  }, [count]);
  const label = current && actionLabel(current, lang);
  return (
    <>
      <dialog
        ref={dialog}
        className={
          current
            ? `spotlight notification-${current.kind} tone-${current.tone}`
            : "spotlight"
        }
        aria-labelledby="spotlight-headline"
        onCancel={(e) => {
          e.preventDefault();
          if (current) onDismiss(current);
        }}
      >
        {current && (
          <div className="spotlight-body" key={current.id}>
            <span className="spotlight-icon" aria-hidden="true">
              <NoticeIcon notice={current} />
            </span>
            <p className="eyebrow">{current.title}</p>
            <h2 id="spotlight-headline">
              {current.headline ?? current.message}
            </h2>
            {current.headline && current.message && <p>{current.message}</p>}
            {!!current.lines?.length && (
              <ul className="notice-lines">
                {current.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
            <div className="spotlight-actions">
              <button
                className="primary"
                autoFocus
                onClick={() => onDismiss(current)}
              >
                {L("Got it", "了解")}
              </button>
              {label &&
                current.action !== "decisions" &&
                current.action !== "world" && (
                  <button onClick={() => onAction(current)}>{label}</button>
                )}
              {spotlights.length > 1 && (
                <small>
                  {L(
                    `1 of ${spotlights.length}`,
                    `${spotlights.length}件中1件目`,
                  )}
                </small>
              )}
            </div>
          </div>
        )}
      </dialog>
      <aside
        className="notification-banner"
        aria-label={L("Game updates", "ゲームからの連絡")}
        aria-live="polite"
        aria-relevant="additions"
      >
        {error && (
          <p className="error notification-error" role="alert">
            {error}
            {onClearError && (
              <button onClick={onClearError}>{L("Dismiss", "閉じる")}</button>
            )}
          </p>
        )}
        {toasts.slice(0, 1).map((notice) => (
          <NoticeCard
            key={notice.id}
            notice={notice}
            lang={lang}
            onAction={onAction}
            onDismiss={onDismiss}
          />
        ))}
        {toasts.length > 1 && (
          <small>
            {L(
              `${toasts.length - 1} more updates`,
              `ほか ${toasts.length - 1}件の連絡`,
            )}
          </small>
        )}
      </aside>
    </>
  );
}
