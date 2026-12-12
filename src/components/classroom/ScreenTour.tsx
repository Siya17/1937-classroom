"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { copy, text, type Copy, type Lang } from "@/lib/presentation";

const STOPS: { id: string; title: Copy; body: Copy }[] = [
  {
    id: "clock",
    title: copy("Time and team actions", "残り時間とチームの行動"),
    body: copy(
      "This is the time left in the round and how many actions your team has. Every device in your team shares the same 2 actions, so agree before you click.",
      "ラウンドの残り時間と、チームの残り行動です。チームの全端末で同じ2行動を共有するので、押す前に相談しましょう。",
    ),
  },
  {
    id: "event",
    title: copy("This round's world event", "今ラウンドの世界の出来事"),
    body: copy(
      "Each round starts with an event that changes some countries' resources. Check what it did to yours.",
      "各ラウンドは、一部の国の資源を変える出来事で始まります。自国への影響を確認しましょう。",
    ),
  },
  {
    id: "cards",
    title: copy("Your decisions", "行動の選択"),
    body: copy(
      "Pick a category, then a card. Before anything happens you see the cost and the possible results, and you confirm.",
      "種類を選び、カードを選びます。実行前に消費と起こりうる結果を確認してから確定します。",
    ),
  },
  {
    id: "diplomacy",
    title: copy("Diplomacy", "外交"),
    body: copy(
      "Offers from other teams arrive here, and also pop up in the corner. Accept, decline, or send your own offer.",
      "他のチームからの提案はここに届き、画面の隅にも表示されます。承認・拒否するか、自分から提案しましょう。",
    ),
  },
  {
    id: "tension",
    title: copy("World tension", "世界の緊張度"),
    body: copy(
      "Everyone shares this number. War and spying raise it; trade and alliances between different groups lower it. If it is low at the end, every independent country earns bonus points.",
      "全員で共有する数値です。戦争と諜報で上がり、異なるグループ間の貿易・同盟で下がります。最後に低ければ、独立国すべてに追加点があります。",
    ),
  },
];

/**
 * Where the tour's bubble goes on a screen `viewport` pixels high: below the
 * highlighted part if it fits, else above it, else over the part's lower
 * edge. It always stays on screen, so its buttons can be reached even when
 * the part is taller than the screen.
 */
export function bubbleTop(
  box: { top: number; bottom: number } | null,
  height: number,
  viewport: number,
) {
  const gap = 14,
    margin = 12,
    lowest = viewport - margin - height,
    top = !box
      ? 80
      : box.bottom + gap <= lowest
        ? box.bottom + gap
        : box.top - gap - height >= margin
          ? box.top - gap - height
          : lowest;
  return Math.max(margin, Math.min(top, lowest));
}

/**
 * A short guided look at the real screen: it highlights one part at a time
 * and explains it. Parts that are not on screen are skipped.
 */
export default function ScreenTour({
  lang,
  onShown,
  onDone,
}: {
  lang: Lang;
  /** Told true while the tour is on screen and false when it goes. */
  onShown?: (shown: boolean) => void;
  onDone: () => void;
}) {
  const [stops] = useState(() =>
    STOPS.filter((s) => document.querySelector(`[data-tour="${s.id}"]`)),
  );
  const [step, setStep] = useState(0),
    [box, setBox] = useState<DOMRect | null>(null),
    // The bubble's own height, once drawn; its text differs at each stop.
    [height, setHeight] = useState(230),
    bubble = useRef<HTMLElement>(null),
    next = useRef<HTMLButtonElement>(null),
    L = (en: string, ja: string) => text(lang, copy(en, ja)),
    stop = stops[step];
  const measure = useCallback(() => {
    const el = stop && document.querySelector(`[data-tour="${stop.id}"]`);
    setBox(el ? el.getBoundingClientRect() : null);
    if (bubble.current) setHeight(bubble.current.offsetHeight);
  }, [stop]);
  useLayoutEffect(() => {
    const el = stop && document.querySelector(`[data-tour="${stop.id}"]`);
    el?.scrollIntoView({ block: "center" });
    const frame = requestAnimationFrame(measure);
    next.current?.focus({ preventScroll: true });
    return () => cancelAnimationFrame(frame);
  }, [stop, measure]);
  useEffect(() => {
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("keydown", key);
    };
  }, [measure, onDone]);
  useEffect(() => {
    onShown?.(true);
    return () => onShown?.(false);
  }, [onShown]);
  useEffect(() => {
    if (!stops.length) onDone();
  }, [stops.length, onDone]);
  if (!stop) return null;
  const pad = 6,
    width = Math.min(360, innerWidth - 24),
    left = box ? Math.max(12, Math.min(box.left, innerWidth - width - 12)) : 12;
  return (
    <div className="tour" role="presentation">
      {box && (
        <div
          className="tour-highlight"
          style={{
            top: box.top - pad,
            left: box.left - pad,
            width: box.width + pad * 2,
            height: box.height + pad * 2,
          }}
        />
      )}
      <section
        ref={bubble}
        className="tour-bubble"
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        style={{ width, left, top: bubbleTop(box, height, innerHeight) }}
      >
        <p className="eyebrow">
          {L("Screen tour", "画面の案内")} · {step + 1} / {stops.length}
        </p>
        <h2 id="tour-title">{text(lang, stop.title)}</h2>
        <p>{text(lang, stop.body)}</p>
        <div className="controls">
          {step > 0 && (
            <button onClick={() => setStep(step - 1)}>
              {L("Back", "戻る")}
            </button>
          )}
          <button
            ref={next}
            className="primary"
            onClick={() =>
              step + 1 < stops.length ? setStep(step + 1) : onDone()
            }
          >
            {step + 1 < stops.length
              ? L("Next", "次へ")
              : L("Start playing", "ゲームを始める")}
          </button>
          <button onClick={onDone}>{L("Skip tour", "案内を閉じる")}</button>
        </div>
      </section>
    </div>
  );
}
