"use client";
import { useEffect, useState } from "react";
import type { State } from "@/lib/classroom";
import { projectorNotices } from "@/lib/notifications";
import { copy, text, type Lang } from "@/lib/presentation";

/** How long a card stays on the projector, in milliseconds. */
const SHOW_FOR = 8000;

/**
 * Big cards on the projected board for public developments that happen while
 * it is open: round starts, battles, liberation, general war, spying, tension
 * changes and round results. Each one closes itself after a few seconds, or on
 * a click; nobody has to tap the projector.
 */
export default function ProjectionSpotlight({
  state: s,
  lang,
}: {
  state: State;
  lang: Lang;
}) {
  // Only what happens after the board opened; nothing is replayed.
  const [since] = useState(() => s.events.at(-1)?.sequence ?? 0),
    [done, setDone] = useState<string[]>([]),
    cards = projectorNotices(s, since, lang),
    current = cards.find((c) => !done.includes(c.id)),
    waiting = cards.filter((c) => !done.includes(c.id)).length - 1;
  const id = current?.id;
  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => setDone((d) => [...d, id]), SHOW_FOR);
    return () => clearTimeout(timer);
  }, [id]);
  if (!current) return null;
  return (
    <div className="projector-spotlight" role="status" aria-live="polite">
      <button
        className={`projector-card tone-${current.tone}`}
        key={current.id}
        onClick={() => setDone((d) => [...d, current.id])}
        aria-label={
          current.title +
          ". " +
          (current.headline ?? "") +
          ". " +
          text(lang, copy("Click to close", "クリックで閉じる"))
        }
      >
        <span className="spotlight-icon" aria-hidden="true">
          {current.icon}
        </span>
        <span className="eyebrow">{current.title}</span>
        <strong className="projector-headline">{current.headline}</strong>
        {current.message && <span>{current.message}</span>}
        {!!current.lines?.length && (
          <span className="projector-lines">
            {current.lines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </span>
        )}
        {waiting > 0 && (
          <small>
            {text(lang, copy(`${waiting} more`, `ほか${waiting}件`))}
          </small>
        )}
        <i
          className="countdown"
          style={{ animationDuration: SHOW_FOR + "ms" }}
        />
      </button>
    </div>
  );
}
