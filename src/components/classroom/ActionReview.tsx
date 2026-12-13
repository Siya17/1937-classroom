import { noBenefit, fixedGains } from "@/lib/decision";
import {
  DevelopmentOdds,
  UpgradePreview,
  NoGainWarning,
} from "./DecisionPreview";
import { moveFamily, MoveArt } from "./MoveCard";
import TreatyPreview from "./TreatyPreview";
import { ItemValue, SymbolIcon, verbs } from "./Symbols";
import {
  ACTIONS,
  text,
  copy,
  costs,
  unavailable,
  themeFor,
  countryName,
  type Lang,
  type ActionId,
  type Resource,
} from "@/lib/presentation";
import {
  activeEffects,
  allies,
  defenceBonus,
  type State,
  type Country,
  type Command,
} from "@/lib/classroom";
import { INITIAL_COUNTRIES } from "@/lib/gameEngine";
import {
  ATTACKS_PER_ROUND,
  BUILD_RULES,
  TENSION,
  TRADE_COST,
  WAR_COST,
  WAR_RESULT,
  allianceCost,
  warOdds,
} from "@/lib/rules";
export default function ActionReview({
  state: s,
  country: c,
  lang,
  action,
  target,
  onTarget,
  onClose,
  onSend,
  busy,
  practice = false,
  viewer = false,
  leader,
}: {
  state: State;
  country: Country;
  lang: Lang;
  action: ActionId;
  target: string;
  onTarget: (s: string) => void;
  onClose?: () => void;
  onSend: (cmd: Command) => void;
  busy: boolean;
  /** Inside the practice: no close button and a practice label. */
  practice?: boolean;
  viewer?: boolean;
  leader?: string;
}) {
  const a = ACTIONS.find((a) => a.id === action)!,
    t = a.target ? s.countries.find((c) => c.name === target) : undefined,
    reason = unavailable(s, c, action, lang, t),
    L = (en: string, ja: string) => text(lang, copy(en, ja)),
    theme = themeFor(action, c.name, s.round),
    build = BUILD_RULES[action],
    // Odds only make sense against an independent country we are not allied
    // with, and when we can pay for the attack.
    odds =
      action === "WAR" &&
      t &&
      !c.master &&
      c.mil >= WAR_COST.mil &&
      !allies(s, c.name).includes(t.name)
        ? warOdds(
            {
              mil: c.mil,
              allies: allies(s, c.name).length,
              ignoreSupport:
                activeEffects(s, c.name, "IGNORE_SUPPORT").length > 0,
            },
            {
              mil: t.mil,
              allies: allies(s, t.name).length,
              bonus: defenceBonus(s, t.name),
            },
          )
        : null,
    fortified = action === "WAR" && t ? defenceBonus(s, t.name) : 0,
    sphere =
      action === "WAR" && activeEffects(s, c.name, "IGNORE_SUPPORT").length > 0,
    // Plain words on what the action does to world tension, where it does.
    tensionNote = (() => {
      if (action === "WAR")
        return copy(
          `World tension rises by ${TENSION.warWon} if you win and ${TENSION.warLost} if you lose, and by ${TENSION.conquest} more if the target is occupied.`,
          `勝てば世界の緊張度が${TENSION.warWon}、負ければ${TENSION.warLost}上がります。相手が占領されるとさらに${TENSION.conquest}上がります。`,
        );
      if (action === "BREAK")
        return copy(
          `World tension rises by ${TENSION.allianceBroken}.`,
          `世界の緊張度が${TENSION.allianceBroken}上がります。`,
        );
      if (action === "SPY")
        return copy(
          `If your agents are caught, world tension rises by ${TENSION.spyCaught}.`,
          `工作員が摘発されると、世界の緊張度が${TENSION.spyCaught}上がります。`,
        );

      return null;
    })(),
    // Diplomatic influence this decision would leave too low for an offer of
    // ours that is still waiting: both sides pay only when it is accepted.
    dipLeft = c.dip - (costs(action, c, t).dip ?? 0),
    shortOffer = s.proposals.find(
      (p) =>
        p.status === "PENDING" &&
        p.from === c.name &&
        dipLeft <
          (p.kind === "TRADE" ? TRADE_COST : allianceCost(p.from, p.to)),
    );
  return (
    <section
      id={practice ? "practice-review" : "action-review"}
      className="review-panel panel move-panel"
      data-move={moveFamily[action]}
      aria-label={L("Review your decision", "行動の確認")}
      tabIndex={-1}
    >
      <MoveArt action={a} country={c} round={s.round} />
      <div className="panel-body">
        <div className="section-heading">
          <h2>
            <SymbolIcon id={action} /> {text(lang, verbs[action])}
            <span className="em-sr"> {text(lang, a.title)}</span>
          </h2>
          {onClose && (
            <button onClick={onClose}>
              {L("Close review", "確認を閉じる")}
            </button>
          )}
        </div>
        {theme && <p className="card-category">{text(lang, theme.title)}</p>}
        <details>
          <summary>{L("Why", "目的")}</summary>
          <p>{text(lang, a.purpose)}</p>
        </details>
        {a.target && (
          <label>
            {L("Choose another country", "相手の国を選ぶ")}
            <select value={target} onChange={(e) => onTarget(e.target.value)}>
              <option value="">
                {L("Choose a country", "国を選んでください")}
              </option>
              {s.countries
                .filter(
                  (t) =>
                    t.name !== c.name &&
                    // Occupied countries may still trade.
                    (!t.master || action === "TRADE") &&
                    (action !== "BREAK" || allies(s, c.name).includes(t.name)),
                )
                .map((t) => (
                  <option key={t.name} value={t.name}>
                    {countryName(t.name, lang)}
                    {t.master ? " · " + L("occupied", "占領中") : ""}
                  </option>
                ))}
            </select>
          </label>
        )}
        <div className="outcome-box">
          {action === "TRADE" || action === "ALLIANCE" ? (
            t ? (
              <>
                <TreatyPreview
                  kind={action}
                  state={s}
                  from={c}
                  to={t}
                  lang={lang}
                />
                <p>
                  <SymbolIcon id="lock" />{" "}
                  {L(
                    "Sending holds one action. It returns if declined, cancelled or expired.",
                    "送信で1行動を確保。拒否・取消・期限切れで戻ります。",
                  )}
                </p>
              </>
            ) : (
              <p>{text(lang, a.result)}</p>
            )
          ) : (
            <>
              <strong>{L("Your team · 1 action", "自国 · 1行動")}</strong>
              {build || fixedGains(c, action) ? (
                <>
                  <UpgradePreview lang={lang} action={action} country={c} />
                  <DevelopmentOdds lang={lang} action={action} country={c} />
                </>
              ) : (
                <>
                  <div className="preview-gains">
                    {Object.entries(costs(action, c, t)).map(([key, n]) => (
                      <ItemValue
                        display="label"
                        key={key}
                        id={key as Resource}
                        lang={lang}
                        change={-n}
                      >
                        −{n}
                      </ItemValue>
                    ))}
                  </div>
                  <p>
                    {action === "SPECIAL"
                      ? text(
                          lang,
                          copy(
                            INITIAL_COUNTRIES.find((d) => d.name_en === c.name)!
                              .special_desc_en,
                            INITIAL_COUNTRIES.find((d) => d.name_en === c.name)!
                              .special_desc_ja,
                          ),
                        )
                      : text(lang, a.result)}
                  </p>
                </>
              )}
            </>
          )}
          {tensionNote && (
            <p>
              <SymbolIcon id="tension" /> {text(lang, tensionNote)}
            </p>
          )}
          {odds && (
            <div className="odds">
              <h3>{L("Your chance to win", "勝利の確率")}</h3>
              <div className="odds-line">
                <strong>{Math.round(odds.chance * 100)}%</strong>
                <div
                  className="meter"
                  role="meter"
                  aria-label={L("Your chance to win", "勝利の確率")}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(odds.chance * 100)}
                >
                  <span style={{ width: `${odds.chance * 100}%` }} />
                </div>
              </div>
              <p>
                {L(
                  `You win ${odds.wins} of the ${odds.total} possible dice results. A tie goes to the defender.`,
                  `サイコロの全${odds.total}通りのうち${odds.wins}通りで勝てます。同点は防衛側の勝ちです。`,
                )}
              </p>
              <p>
                {L(
                  `Your strength is ${odds.attack} plus one die. ${countryName(t!.name, "en")}’s is ${odds.defense} plus one die. Allies’ support is already included.`,
                  `あなたの戦力は${odds.attack}にサイコロ1個、${countryName(t!.name, "ja")}は${odds.defense}にサイコロ1個です。同盟国の援軍を含みます。`,
                )}
              </p>
              {fortified > 0 && (
                <p>
                  {L(
                    `${countryName(t!.name, "en")} has fortifications worth +${fortified}.`,
                    `${countryName(t!.name, "ja")}には+${fortified}の防衛強化があります。`,
                  )}
                </p>
              )}
              {sphere && (
                <p>
                  {L(
                    "Your Imperial Sphere ignores the defender’s allied support in this attack.",
                    "この攻撃では、防衛側の同盟国の援軍を無効にします。",
                  )}
                </p>
              )}
            </div>
          )}

          {shortOffer && !["TRADE", "ALLIANCE"].includes(action) && (
            <p className="availability">
              {L(
                `This leaves you ${dipLeft} diplomatic influence, but your offer to ${countryName(shortOffer.to, "en")} needs ${shortOffer.kind === "TRADE" ? TRADE_COST : allianceCost(shortOffer.from, shortOffer.to)} when it is accepted.`,
                `実行すると外交力が${dipLeft}になりますが、${countryName(shortOffer.to, "ja")}への提案の承認には${shortOffer.kind === "TRADE" ? TRADE_COST : allianceCost(shortOffer.from, shortOffer.to)}必要です。`,
              )}
            </p>
          )}
        </div>
        {action === "WAR" && (
          <details>
            <summary>{L("How this works", "仕組みを見る")}</summary>
            <p>
              {L(
                `You must leave an alliance before attacking that ally. Each country can attack ${ATTACKS_PER_ROUND === 1 ? "once" : ATTACKS_PER_ROUND + " times"} per round. Both countries roll a six-sided die and add military strength plus support from allies. Your military strength is counted after paying the attack cost. Each ally adds 2, up to a total of 4, and fortifications add to the defender. A tie favors the defender.`,
                `同盟国を攻撃する前に同盟を解消する必要があります。攻撃は1ラウンドに${ATTACKS_PER_ROUND}回まで。双方が6面サイコロを振り、軍事力と援軍を加えます。攻撃側は消費後の軍事力を使用。同盟1国につき2、最大4の援軍。防衛側は要塞などの強化も加算。同点は防衛側の勝利です。`,
              )}
            </p>
            <p>
              {L(
                `Victory: gain ${WAR_RESULT.victoryPoints} victory points; take up to ${WAR_RESULT.loot} economy; the target loses ${WAR_RESULT.damage.econ} economy and ${WAR_RESULT.damage.mil} military strength. Defeat: lose another ${WAR_RESULT.defeatMilitaryLoss} military strength; the defender gains ${WAR_RESULT.defenderPoints} victory points. If victory leaves the target with no economy or military strength, it becomes occupied.`,
                `勝利：勝利点${WAR_RESULT.victoryPoints}と経済力を最大${WAR_RESULT.loot}獲得。相手の経済力が${WAR_RESULT.damage.econ}、軍事力が${WAR_RESULT.damage.mil}減少。敗北：軍事力を追加で${WAR_RESULT.defeatMilitaryLoss}失い、相手が勝利点${WAR_RESULT.defenderPoints}を獲得。勝利後に相手の経済力か軍事力が0になると占領します。`,
              )}
            </p>
          </details>
        )}
        {t && (
          <div className="item-line">
            {countryName(t.name, lang)}{" "}
            {(["econ", "mil", "pol", "dip"] as const).map((r) => (
              <ItemValue display="label" key={r} id={r} lang={lang}>
                {t[r]}
              </ItemValue>
            ))}
          </div>
        )}
        {reason && <p className="availability">{reason}</p>}
        {viewer ? (
          <p className="hint">
            {leader && <strong>{leader} · </strong>}
            {L(
              "Only your leader can confirm this choice.",
              "この選択を確定できるのはリーダーだけです。",
            )}
          </p>
        ) : !reason && noBenefit(c, action) ? (
          <NoGainWarning
            key={action}
            lang={lang}
            disabled={busy}
            confirm={() =>
              onSend({ type: "ORDER", action, confirmNoGain: true })
            }
          />
        ) : (
          <button
            className="primary"
            aria-label={
              practice
                ? undefined
                : ["TRADE", "ALLIANCE"].includes(action)
                  ? L("Send this proposal", "この提案を送る")
                  : L("Confirm this action", "この行動を実行")
            }
            disabled={busy || !!reason || (a.target && !t)}
            onClick={() =>
              onSend({
                type: ["TRADE", "ALLIANCE"].includes(action)
                  ? "PROPOSE"
                  : "ORDER",
                action,
                target: a.target ? target : undefined,
              })
            }
          >
            {practice
              ? L("Try the practice action", "練習の行動を試す")
              : ["TRADE", "ALLIANCE"].includes(action)
                ? L("Offer", "提案")
                : L("Confirm", "確定")}
          </button>
        )}
      </div>
    </section>
  );
}
