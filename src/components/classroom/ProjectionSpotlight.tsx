"use client";
import { useEffect, useState } from "react";
import type { State } from "@/lib/classroom";
import { copy, text, type Lang } from "@/lib/presentation";
import { Atlas } from "./Atlas";
import { miniatures } from "@/lib/portrait";
import { SymbolIcon } from "./Symbols";
import { awards, bulletins } from "@/lib/bulletins";
export default function ProjectionSpotlight({
  state: s,
  lang,
}: {
  state: State;
  lang: Lang;
}) {
  const [since] = useState(() => s.events.at(-1)?.sequence ?? 0),
    [done, setDone] = useState<number[]>([]);
  const lines = bulletins(s, lang);
  const news = lines.find((n) => n.id > since && !done.includes(n.id)),
    id = news?.id;
  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => setDone((old) => [...old, id]), 5000);
    return () => clearTimeout(timer);
  }, [id]);
  const last = lines.sort((a, b) => b.id - a.id)[0];
  const featured = news ?? last;
  const medal =
    featured && awards(s).some((a) => a.sequence === featured.id) ? (
      <span className="atlas-award">
        <SymbolIcon id="medal" />
      </span>
    ) : null;
  return (
    <>
      {miniatures && <Atlas state={s} lang={lang} highlight={id} />}{" "}
      {news ? (
        <button
          className="newswire"
          role="status"
          aria-live="polite"
          onClick={() => setDone((old) => [...old, news.id])}
        >
          <strong>
            {medal}
            {news.headline}
          </strong>
          <span>{news.detail}</span>
        </button>
      ) : (
        <div className="newswire idle">
          {last ? (
            <>
              <strong>
                {medal}
                {last.headline}
              </strong>
              <span>{last.detail}</span>
            </>
          ) : (
            text(
              lang,
              copy(
                "World desk · Watching for major developments",
                "国際速報 · 重要な動きをお知らせします",
              ),
            )
          )}
        </div>
      )}
    </>
  );
}
