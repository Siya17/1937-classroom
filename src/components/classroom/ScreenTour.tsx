"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { copy, text, type Copy, type Lang } from "@/lib/presentation";

function tourTarget(id: string) {
  return Array.from(
    document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`),
  ).find((el) => el.getClientRects().length > 0);
}
const STOPS: { id: string; title: Copy; body: Copy }[] = [
  {
    id: "clock",
    title: copy("Time and team actions", "残り時間とチームの行動"),
    body: copy(
      "Your team has two actions. Decide together. Only the leader submits.",
      "各チームの行動は2回です。相談してからリーダーが確定します。",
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
      "Try a suggestion or open All actions. Compare costs and odds. A guaranteed result needs no roll.",
      "おすすめを選ぶか、すべての行動を開きます。費用と確率を比べましょう。結果が確定しているときはサイコロを使いません。",
    ),
  },
  {
    id: "diplomacy",
    title: copy("Diplomacy", "外交"),
    body: copy(
      "Check Diplomacy for offers. Your leader can accept, decline or withdraw a proposal.",
      "外交で提案を確認します。リーダーが承認・拒否・取消を行えます。",
    ),
  },
  {
    id: "tension",
    title: copy("World tension", "世界の緊張度"),
    body: copy(
      "Trade and alliances across groups lower tension. If it ever reaches 10, general war starts and the peace bonus is lost.",
      "異なるグループ間の貿易・同盟は緊張度を下げます。一度でも10に達すると全面戦争となり、平和ボーナスは消滅します。",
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
  const [stops] = useState(() => STOPS.filter((s) => tourTarget(s.id)));
  const [step, setStep] = useState(0),
    [box, setBox] = useState<DOMRect | null>(null),
    // The bubble's own height, once drawn; its text differs at each stop.
    [height, setHeight] = useState(230),
    bubble = useRef<HTMLElement>(null),
    next = useRef<HTMLButtonElement>(null),
    L = (en: string, ja: string) => text(lang, copy(en, ja)),
    stop = stops[step];
  const measure = useCallback(() => {
    const el = stop && tourTarget(stop.id);
    setBox(el ? el.getBoundingClientRect() : null);
    if (bubble.current) setHeight(bubble.current.offsetHeight);
  }, [stop]);
  useLayoutEffect(() => {
    const el = stop && tourTarget(stop.id);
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
