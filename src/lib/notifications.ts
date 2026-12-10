import type { State } from "./classroom";
import { EVENT_DECK } from "./gameEngine";
import { copy, countryName, readable, text, type Lang } from "./presentation";
export type Notice = {
  id: string;
  message: string;
  headline?: string;
  proposalId?: string;
  kind: "offer" | "reply" | "news" | "round" | "event";
};
export function getNotices(s: State, country: string, lang: Lang): Notice[] {
  const worldEvent = EVENT_DECK.find((event) => event.code === s.event);
  const description =
    worldEvent && readable(copy(worldEvent.desc_en, worldEvent.desc_ja));
  const news: Notice[] =
    worldEvent && description && ["RUNNING", "PAUSED"].includes(s.phase)
      ? [
          {
            id: "news:" + s.round,
            kind: "news",
            headline: text(lang, copy(worldEvent.name_en, worldEvent.name_ja)),
            message: text(lang, description),
          },
        ]
      : [];
  const offers = s.proposals
    .filter((p) => p.to === country && p.status === "PENDING")
    .map((p) => ({
      id: "offer:" + p.id,
      proposalId: p.id,
      kind: "offer" as const,
      message:
        countryName(p.from, lang) +
        " " +
        text(
          lang,
          p.kind === "ALLIANCE"
            ? copy("proposes an alliance.", "が同盟を提案しています。")
            : copy("proposes a trade agreement.", "が貿易を提案しています。"),
        ),
    }));
  const replies: Notice[] = s.proposals
    .filter(
      (p) =>
        p.round === s.round &&
        ((p.from === country && ["ACCEPTED", "DECLINED"].includes(p.status)) ||
          (p.to === country && p.status === "CANCELLED")),
    )
    .map((p) => ({
      id: "reply:" + p.id + ":" + p.status,
      proposalId: p.id,
      kind: "reply",
      message:
        countryName(p.status === "CANCELLED" ? p.from : p.to, lang) +
        " " +
        text(
          lang,
          p.status === "ACCEPTED"
            ? copy("accepted your proposal.", "が提案を承認しました。")
            : p.status === "CANCELLED"
              ? copy("withdrew the proposal.", "が提案を取り消しました。")
              : copy("declined your proposal.", "が提案を拒否しました。"),
        ),
    }));
  const events = s.events
    .filter((e) => e.round === s.round)
    .flatMap<Notice>((e) => {
      const change = e.changes?.find((c) => c.country === country);
      if (e.kind === "SABOTAGE" && e.target === country)
        return [
          {
            id: "event:" + e.sequence,
            kind: "event" as const,
            message: text(
              lang,
              copy(
                "Your country was sabotaged. Check your resources.",
                "自国が破壊工作を受けました。資源を確認しましょう。",
              ),
            ),
          },
        ];
      if (e.kind === "GENERAL_WAR")
        return [
          {
            id: "event:" + e.sequence,
            kind: "event" as const,
            message: text(
              lang,
              copy(
                "General war has broken out. The peace bonus is lost, and independent countries lose economy each round.",
                "全面戦争が勃発しました。平和ボーナスは失われ、独立国は毎ラウンド経済力を失います。",
              ),
            ),
          },
        ];
      if (e.category === "ROUND")
        return [
          {
            id: "event:" + e.sequence,
            kind: "round" as const,
            message: text(
              lang,
              copy(
                "The round has closed. Review your victory points.",
                "ラウンドが終了しました。勝利点を確認しましょう。",
              ),
            ),
          },
        ];
      if (change?.before.master !== change?.after.master && change)
        return [
          {
            id:
              "status:" +
              e.round +
              ":" +
              e.at +
              ":" +
              (change.after.master ?? "independent"),
            kind: "event" as const,
            message: change.after.master
              ? text(
                  lang,
                  copy(
                    "Your country is now occupied. You can rebuild and resist.",
                    "自国が占領されました。復興と抵抗で独立を目指せます。",
                  ),
                )
              : text(
                  lang,
                  copy(
                    "Your country is independent again.",
                    "自国が再び独立しました。",
                  ),
                ),
          },
        ];
      if (e.category === "WAR" && e.command?.target === country)
        return [
          {
            id: "event:" + e.sequence,
            kind: "event" as const,
            message: text(
              lang,
              copy(
                "Another country attacked you. Review the battle result.",
                "他国が自国を攻撃しました。戦闘の結果を確認しましょう。",
              ),
            ),
          },
        ];
      if (
        change &&
        e.command?.target === country &&
        (e.command.action === "SPY" || e.command.type === "ADJUST")
      )
        return [
          {
            id: "event:" + e.sequence,
            kind: "event" as const,
            message: text(
              lang,
              e.command.type === "ADJUST"
                ? copy(
                    "Your teacher adjusted your country’s resources or points.",
                    "教員が自国の資源または得点を調整しました。",
                  )
                : copy(
                    "Another country’s action changed your resources.",
                    "他国の行動で自国の資源が変わりました。",
                  ),
            ),
          },
        ];
      return [];
    });
  return Array.from(
    new Map(
      [...offers, ...replies, ...news, ...events].map((n) => [n.id, n]),
    ).values(),
  );
}
