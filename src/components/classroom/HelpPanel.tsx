import { text, copy, type Lang } from "@/lib/presentation";
import { SymbolIcon } from "./Symbols";
import RoundTimeline from "./RoundTimeline";
import {
  ATTACKS_PER_ROUND,
  CALM_MAX,
  RISING_MAX,
  TENSION,
  WAR_RESULT,
  peaceBonus,
} from "@/lib/rules";
export default function HelpPanel({
  lang,
  onPractice,
  onBriefing,
  onTour,
}: {
  lang: Lang;
  onPractice: () => void;
  /** Absent for the teacher, who has no country. */
  onBriefing?: () => void;
  onTour?: () => void;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    calmPoints = peaceBonus(0, false),
    risingPoints = peaceBonus(CALM_MAX + 1, false);
  return (
    <section className="panel">
      <div className="panel-body">
        <h2>{L("Help with your next decision", "次の行動のためのヘルプ")}</h2>
        <div className="controls">
          <button className="primary" onClick={onPractice}>
            {L("Try the 2-minute practice", "2分間の練習を試す")}
          </button>
          {onBriefing && (
            <button onClick={onBriefing}>
              {L("Read your country briefing", "国の概要を読む")}
            </button>
          )}
          {onTour && (
            <button onClick={onTour}>
              {L("Show me around the screen", "画面の案内を見る")}
            </button>
          )}
        </div>
        <h3>{L("How a round works", "ラウンドの流れ")}</h3>
        <RoundTimeline lang={lang} />
        <details>
          <summary>
            <SymbolIcon id="world" />{" "}
            {L("World events and chance", "世界の出来事と確率")}
          </summary>
          <p>
            {L(
              "Each new game uses a deck of 10 shared events. Each remaining event is equally likely. The deck resets only after all 10 appear. Practice skips the draw.",
              "新しいゲームでは、全チーム共通の出来事を残りのカードから同じ確率で1枚引きます。10枚すべてが出たら引き直します。練習では引きません。",
            )}
          </p>
          <p>
            {L(
              "Develop gives +2 economy on a roll of 4–10 (70%) or +1 on 1–3 (30%). Skipping the animation keeps the roll. Resources stop at 15. If only one gain is possible, the card shows that amount.",
              "発展は出目4〜10（70％）で経済力＋2、1〜3（30％）で＋1です。スキップしても出目は変わりません。資源の上限は15です。結果が1通りなら、その値を表示します。",
            )}
          </p>
          <p>
            {L(
              "You need the full cost even if the gain is zero. Choose Go back to keep your resources or Spend anyway to pay. Round estimates can change before scoring.",
              "増加が0でも全額が必要です。「戻る」なら消費しません。「それでも実行」で費用を支払います。予想点はラウンド終了まで変わることがあります。",
            )}
          </p>
        </details>
        <h3>
          {L("What should I do each round?", "各ラウンドでは何をすればよい？")}
        </h3>
        <ol>
          <li>
            {L(
              "Check your country’s scoring goals and current resources.",
              "自国の得点目標と現在の資源を確認します。",
            )}
          </li>
          <li>
            {L(
              "Talk to other teams and consider your options.",
              "他のチームと話し合い、選択肢を考えます。",
            )}
          </li>
          <li>
            {L(
              "Review a card’s cost and possible result before confirming.",
              "確定する前にカードの消費と結果を確認します。",
            )}
          </li>
          <li>
            {L(
              "Your team shares two actions. Sending an offer holds one until it is answered; accepting a treaty also uses one.",
              "チームの行動は2回まで。提案を送ると返答まで1行動が確保され、条約の承認でも1行動を使います。",
            )}
          </li>
          <li>
            {L(
              "When the round closes, review your victory points and wait for your teacher.",
              "終了後は勝利点を確認し、教員の次の開始を待ちます。",
            )}
          </li>
        </ol>
        <details>
          <summary>
            {L("How trade and alliances work", "貿易・同盟の仕組み")}
          </summary>
          <p>
            {L(
              "Sending a proposal holds 1 of your team actions until the other team answers. If they decline, you cancel, or the round ends, you get the action back. If accepted, the held action is spent, the other team spends one too, and both pay diplomatic influence. Trade gives each side 1 economy. Alliances give each side 1 political power and battle support. Same-ideology alliances or alliances involving a neutral country cost 1 diplomatic influence each; other alliances cost 2 each. At most 3 allies. One accepted trade per country pair each round. Occupied countries can still trade, but not make alliances.",
              "提案を送ると、相手が返答するまでチームの1行動が確保されます。拒否・取消・ラウンド終了で行動は戻ります。承認されると確保した行動を使い、相手も1行動を使い、双方が外交力を支払います。貿易は双方の経済力が1増加。同盟は政治力が1増加し援軍を得ます。同陣営か中立国を含む同盟は双方の外交力1、それ以外は2。最大3同盟国。同じ相手との貿易承認は1ラウンド1回まで。占領中の国も貿易はできますが、同盟は結べません。",
            )}
          </p>
        </details>
        <details>
          <summary>
            {L("How combat and occupation work", "戦闘・占領の仕組み")}
          </summary>
          <p>
            {L(
              `Attacking uses 2 military strength and 1 political power, and each country can attack ${ATTACKS_PER_ROUND === 1 ? "once" : ATTACKS_PER_ROUND + " times"} a round. After paying, add your remaining military strength, a six-sided die roll, and 2 support per ally (maximum 4). The defender adds military strength, its roll, allied support and any fortifications. Ties favor defense. Victory gives ${WAR_RESULT.victoryPoints} victory points, takes up to ${WAR_RESULT.loot} economy, and removes ${WAR_RESULT.damage.econ} economy and ${WAR_RESULT.damage.mil} military strength from the target. Defeat costs ${WAR_RESULT.defeatMilitaryLoss} more military strength and gives the defender ${WAR_RESULT.defenderPoints} victory points. A target with zero economy or military strength after a successful attack becomes occupied.`,
              `攻撃は軍事力2と政治力1を消費し、1ラウンドに${ATTACKS_PER_ROUND}回まで。その後の軍事力に6面サイコロと同盟援軍（1国2、最大4）を加えます。防衛側も軍事力、サイコロ、援軍、防衛強化を合計。同点は防衛側勝利。攻撃勝利で勝利点${WAR_RESULT.victoryPoints}と経済力を最大${WAR_RESULT.loot}獲得し、相手の経済力が${WAR_RESULT.damage.econ}、軍事力が${WAR_RESULT.damage.mil}減少。敗北すると軍事力を追加で${WAR_RESULT.defeatMilitaryLoss}失い、相手が勝利点${WAR_RESULT.defenderPoints}を獲得。勝利後に相手の経済力か軍事力が0なら占領します。`,
            )}
          </p>
          <p>
            {L(
              `Occupied countries can rebuild, resist, or trade. Resistance costs 2 political power and succeeds half the time. Independence restores economy and military strength to at least 3. Conquering an occupier frees its occupied countries and gives ${WAR_RESULT.liberationPoints} victory points for each one freed. Occupied countries pay 1 economy in tribute to their occupier at round end if they have more than 1 economy; the history shows each payment.`,
              `占領中も復興、抵抗、貿易ができます。抵抗は政治力2を消費し、半分の確率で独立。独立すると経済力と軍事力が最低3になります。占領者を征服すると属国を解放し、1国につき勝利点${WAR_RESULT.liberationPoints}を獲得。占領国の経済力が2以上ならラウンド終了時に占領国へ経済力1を貢納し、履歴に表示されます。`,
            )}
          </p>
        </details>
        <details>
          <summary>
            {L("How world tension works", "世界の緊張度の仕組み")}
          </summary>
          <p>
            {L(
              `Every team shares one world tension number, from 0 to ${TENSION.max}. It starts at ${TENSION.start}. A won attack raises it by ${TENSION.warWon}, a lost attack by ${TENSION.warLost}, and a conquest by ${TENSION.conquest} more. A caught spy raises it by ${TENSION.spyCaught}, and so does leaving an alliance. A trade or alliance between countries of different groups lowers it by 1, and so does the Peace Treaty event.`,
              `全チームが0~${TENSION.max}の「世界の緊張度」を共有します。最初は${TENSION.start}。攻撃に勝つと${TENSION.warWon}、負けると${TENSION.warLost}上がり、占領でさらに${TENSION.conquest}上がります。摘発された工作員と同盟の解消は${TENSION.spyCaught}上がります。異なるグループ間の貿易・同盟と平和条約イベントは1下がります。`,
            )}
          </p>
          <p>
            {L(
              `When the last round closes, every independent country earns ${calmPoints} victory points if tension is ${CALM_MAX} or less, ${risingPoints} if it is ${CALM_MAX + 1} to ${RISING_MAX}, and none if it is ${RISING_MAX + 1} or more. If tension reaches ${TENSION.max}, general war breaks out: the bonus is lost for good, and every independent country loses ${TENSION.generalWarEconomyLoss} economy at the start of each later round.`,
              `最終ラウンド終了時、緊張度が${CALM_MAX}以下なら独立国すべてに勝利点${calmPoints}、${CALM_MAX + 1}~${RISING_MAX}なら${risingPoints}、${RISING_MAX + 1}以上なら0です。緊張度が${TENSION.max}に達すると全面戦争が勃発し、平和ボーナスは失われ、以後の各ラウンド開始時に独立国は経済力${TENSION.generalWarEconomyLoss}を失います。`,
            )}
          </p>
        </details>
        <details>
          <summary>{L("Sabotage and spying", "破壊工作と諜報")}</summary>
          <p>
            {L(
              "A successful sabotage hurts the target, and the class is told what happened to the target but not who did it. If the mission fails, your agents are named in public and world tension rises.",
              "破壊工作が成功すると、相手に被害が出ますが、誰の仕業かは公表されません。失敗すると工作員が公になり、世界の緊張度が上がります。",
            )}
          </p>
        </details>
        <details>
          <summary>
            {L("How round scoring works", "ラウンド得点の仕組み")}
          </summary>
          <p>
            {L(
              "At round close, every country gets 1 victory point and independent countries also get any earned bonuses. Points from decisions during the round are added when those decisions happen. Tribute is paid before scores are calculated. Resources cannot exceed 15; victory points have no limit. Countries with equal final scores share a place.",
              "ラウンド終了時に各国が勝利点1を獲得し、独立国は達成済みの追加点も得ます。ラウンド中の行動による得点はその場で加算されます。貢納の後に得点を計算。資源は最大15、勝利点は上限なし。最終得点が同じなら同順位です。",
            )}
          </p>
        </details>
      </div>
    </section>
  );
}
