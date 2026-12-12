import type { State } from "./classroom";
import { agreement } from "./empire";
import { copy, countryName, eventTitle, text, type Lang } from "./presentation";

export const medalTypes = {
  diplomat: [
    copy("Master Diplomat", "外交の達人"),
    copy(
      "Completed deals with two different countries.",
      "異なる2か国と協定を成立させた。",
    ),
  ],
  builder: [
    copy("Economic Builder", "経済の立役者"),
    copy(
      "Grew the economy through development in two rounds.",
      "異なる2ラウンドで開発により経済力を上げた。",
    ),
  ],
  peace: [
    copy("Peacemaker", "平和の使者"),
    copy(
      "Reached an agreement that lowered world tension.",
      "協定を成立させて世界の緊張度を下げた。",
    ),
  ],
};
export type Medal = keyof typeof medalTypes;
type Award = { country: string; medal: Medal; sequence: number };
export function awards(s: State) {
  const awards: Award[] = [],
    partners = new Map<string, Set<string>>(),
    growth = new Map<string, Set<number>>();
  for (const e of s.events) {
    if (e.visibleTo) continue;
    const give = (country: string, medal: Medal) => {
      if (!awards.some((a) => a.country === country && a.medal === medal))
        awards.push({ country, medal, sequence: e.sequence });
    };
    const p = agreement(s, e);
    if (p)
      for (const [country, other] of [
        [p.from, p.to],
        [p.to, p.from],
      ]) {
        const contacts = partners.get(country) ?? new Set<string>();
        partners.set(country, contacts.add(other));
        if (contacts.size >= 2) give(country, "diplomat");
        if (e.tension && e.tension.after < e.tension.before)
          give(country, "peace");
      }
    if (
      e.actor &&
      e.command?.type === "ORDER" &&
      ["BUILD_ECON", "REBUILD"].includes(e.command.action ?? "")
    ) {
      const change = e.changes?.find((c) => c.country === e.actor);
      if (change && change.after.econ > change.before.econ) {
        const rounds = growth.get(e.actor) ?? new Set<number>();
        growth.set(e.actor, rounds.add(e.round));
        if (rounds.size >= 2) give(e.actor, "builder");
      }
    }
  }
  return awards;
}

export function bulletins(s: State, lang: Lang, since = 0) {
  const won = awards(s),
    L = (en: string, ja: string) =>
      lang === "dual" ? en + "\n" + ja : text(lang, copy(en, ja));
  const entries = s.events.filter(
    (e) =>
      e.sequence > since &&
      e.round === s.round &&
      !e.visibleTo &&
      !e.command?.reason &&
      e.category !== "GM",
  );
  const war = entries.find((e) => e.kind === "GENERAL_WAR");
  return entries
    .flatMap((e) => {
      const p = agreement(s, e),
        t = e.tension,
        medals = won.filter((a) => a.sequence === e.sequence);
      if (
        e.kind === "GENERAL_WAR" ||
        (!p && !t && !e.battle && !medals.length && e.kind !== "LIBERATION")
      )
        return [];
      if (
        e.kind === "LIBERATION" &&
        entries.some((other) => other.at === e.at && other.battle)
      )
        return [];
      const crisis = war && war.at === e.at && t?.after === 10;
      const pair = (l: Lang) =>
        p ? [countryName(p.from, l), countryName(p.to, l)] : [];
      const headline = p
        ? L(
            pair("en").join(" and ") +
              (p.kind === "TRADE" ? " agree to trade" : " form an alliance"),
            pair("ja").join("と") +
              (p.kind === "TRADE" ? "が貿易協定を締結" : "が同盟を締結"),
          )
        : e.battle || e.kind === "LIBERATION"
          ? eventTitle(e, lang)
          : medals.length && e.actor
            ? countryName(e.actor, lang) +
              L(" grows its economy", "が経済を発展")
            : L("World tension shifts", "世界の緊張度が変化");
      const detail = [
        t && L("Tension", "緊張度") + " " + t.before + " → " + t.after,
        ...Array.from(new Set(medals.map((a) => a.medal))).map(
          (id) =>
            medals
              .filter((a) => a.medal === id)
              .map((a) => countryName(a.country, lang))
              .join(" & ") +
            " · " +
            text(lang, medalTypes[id][0]),
        ),
      ]
        .filter(Boolean)
        .join("  ·  ");
      return [
        {
          id: e.sequence,
          priority: crisis ? 4 : e.battle ? 3 : p ? 2 : 1,
          headline: crisis
            ? L("General war breaks out", "全面戦争が勃発") + " · " + headline
            : headline,
          detail,
        },
      ];
    })
    .sort((a, b) => Number(b.priority === 4) - Number(a.priority === 4));
}
