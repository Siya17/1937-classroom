import { Award, Handshake, Landmark } from "lucide-react";
import { awards, medalTypes, type Medal } from "@/lib/bulletins";
import type { State } from "@/lib/classroom";
import { countryName, text, copy, type Lang } from "@/lib/presentation";

export default function Honours({
  state: s,
  lang,
}: {
  state: State;
  lang: Lang;
}) {
  const won = awards(s),
    L = (en: string, ja: string) => text(lang, copy(en, ja));
  return (
    <section className="honours">
      <h2>{L("Medals", "メダル")}</h2>
      <p>
        {L(
          "Every qualifying country earns a medal. Scores and ties stay unchanged.",
          "条件を満たす国すべてに授与。得点や同点の順位には影響しません。",
        )}
      </p>
      <div className="medals">
        {(Object.keys(medalTypes) as Medal[]).map((key) => {
          const Icon = { builder: Landmark, peace: Award, diplomat: Handshake }[
              key
            ],
            names = won
              .filter((a) => a.medal === key)
              .map((a) => countryName(a.country, lang));
          return (
            <article key={key}>
              <Icon size={35} aria-hidden />
              <strong>{text(lang, medalTypes[key][0])}</strong>
              <p>{text(lang, medalTypes[key][1])}</p>
              <b>{names.join(" · ") || L("No recipients yet", "該当国なし")}</b>
            </article>
          );
        })}
      </div>
    </section>
  );
}
