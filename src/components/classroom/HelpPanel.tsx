import { text, copy, type Lang } from "@/lib/presentation";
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
}: {
  lang: Lang;
  onPractice: () => void;
  onBriefing: () => void;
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
          <button onClick={onBriefing}>
            {L("Read your country briefing", "国の概要を読む")}
          </button>
        </div>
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
              "Your team shares two actions. Accepting a treaty also uses one.",
              "チームの行動は2回まで。条約の承認も1行動を使います。",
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
              "Sending a proposal is free and reserves nothing. You still need an action left to send it. If accepted, each side spends one action and diplomatic influence. Trade gives each side 1 economy. Alliances give each side 1 political power and battle support. Same-ideology alliances or alliances involving a neutral country cost 1 diplomatic influence each; other alliances cost 2 each. At most 3 allies. One accepted trade per country pair each round. Pending proposals expire at round end.",
              "送信に消費はなく、行動や資源は確保されません。送信には残り行動が必要です。承認時に双方が1行動と外交力を消費します。貿易は双方の経済力が1増加。同盟は政治力が1増加し援軍を得ます。同陣営か中立国を含む同盟は双方の外交力1、それ以外は2。最大3同盟国。同じ相手との貿易承認は1ラウンド1回まで。未承認の提案は終了時に期限切れになります。",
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
              "Occupied countries can rebuild or resist. Resistance costs 2 political power and succeeds half the time. Independence restores economy and military strength to at least 3. Conquering an occupier frees its occupied countries and gives 2 victory points for each one freed. Occupied countries pay 1 economy at round end if they have more than 1 economy.",
              "占領中も復興や抵抗ができます。抵抗は政治力2を消費し、半分の確率で独立。独立すると経済力と軍事力が最低3になります。占領者を征服すると属国を解放し、1国につき勝利点2を獲得。占領国の経済力が2以上ならラウンド終了時に経済力1を支払います。",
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
              `全チームが0〜${TENSION.max}の「世界の緊張度」を共有します。最初は${TENSION.start}。攻撃に勝つと${TENSION.warWon}、負けると${TENSION.warLost}上がり、占領でさらに${TENSION.conquest}上がります。摘発された工作員と同盟の解消は${TENSION.spyCaught}上がります。異なるグループ間の貿易・同盟と平和条約イベントは1下がります。`,
            )}
          </p>
          <p>
            {L(
              `When the last round closes, every independent country earns ${calmPoints} victory points if tension is ${CALM_MAX} or less, ${risingPoints} if it is ${CALM_MAX + 1} to ${RISING_MAX}, and none if it is ${RISING_MAX + 1} or more. If tension reaches ${TENSION.max}, general war breaks out: the bonus is lost for good, and every independent country loses ${TENSION.generalWarEconomyLoss} economy at the start of each later round.`,
              `最終ラウンド終了時、緊張度が${CALM_MAX}以下なら独立国すべてに勝利点${calmPoints}、${CALM_MAX + 1}〜${RISING_MAX}なら${risingPoints}、${RISING_MAX + 1}以上なら0です。緊張度が${TENSION.max}に達すると全面戦争が勃発し、平和ボーナスは失われ、以後の各ラウンド開始時に独立国は経済力${TENSION.generalWarEconomyLoss}を失います。`,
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
