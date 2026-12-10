export enum Ideology {
  FASCIST = "Fascist/ファシスト",
  LIBERAL = "Liberal/自由主義",
  COMMUNIST = "Communist/共産主義",
  NEUTRAL = "Neutral/中立",
}

export type ResourceType = "econ" | "mil" | "pol" | "dip";

export interface CountryDefinition {
  name_en: string;
  name_ja: string;
  flag: string;
  ideology: Ideology;
  econ: number;
  mil: number;
  pol: number;
  dip: number;
  special_code: string;
  special_title_en: string;
  special_title_ja: string;
  special_desc_en: string;
  special_desc_ja: string;
  history_en: string;
  history_ja: string;
}

export const INITIAL_COUNTRIES: CountryDefinition[] = [
  {
    name_en: "Germany",
    name_ja: "ドイツ",
    flag: "🇩🇪",
    ideology: Ideology.FASCIST,
    econ: 6,
    mil: 8,
    pol: 6,
    dip: 4,
    special_code: "GER_REARM",
    special_title_en: "Massive Rearmament",
    special_title_ja: "再軍備宣言",
    special_desc_en: "Grants +2 Military instantly.",
    special_desc_ja: "軍事力を即座に+2増加。",
    history_en: "Aggressive expansionist aiming for European hegemony.",
    history_ja: "欧州制覇を目論むファシズムの軍事強国。",
  },
  {
    name_en: "Japan",
    name_ja: "日本",
    flag: "🇯🇵",
    ideology: Ideology.FASCIST,
    econ: 5,
    mil: 7,
    pol: 5,
    dip: 4,
    special_code: "JPN_EXPAND",
    special_title_en: "Imperial Sphere",
    special_title_ja: "大東亜共栄圏動員",
    special_desc_en:
      "Your next attack this round ignores the defender's allied support.",
    special_desc_ja:
      "このラウンドの次の攻撃では、防衛側の同盟国の援軍を無効にします。",
    history_en: "Dominant Asian empire with powerful naval and army forces.",
    history_ja: "アジアの覇権と資源確保を目指す軍事帝国。",
  },
  {
    name_en: "Italy",
    name_ja: "イタリア",
    flag: "🇮🇹",
    ideology: Ideology.FASCIST,
    econ: 5,
    mil: 6,
    pol: 5,
    dip: 5,
    special_code: "ITA_RALLY",
    special_title_en: "Fascist Rally",
    special_title_ja: "ファシスト国民総決起",
    special_desc_en: "Grants +3 Politics instantly.",
    special_desc_ja: "政治力を即座に+3増加。",
    history_en: "Mediterranean power aspiring to revive Roman glory.",
    history_ja: "地中海の覇権とローマ帝国の再興を掲げる。",
  },
  {
    name_en: "Spain",
    name_ja: "スペイン",
    flag: "🇪🇸",
    ideology: Ideology.FASCIST,
    econ: 4,
    mil: 4,
    pol: 3,
    dip: 3,
    special_code: "ESP_REBUILD",
    special_title_en: "Wartime Reconstruction",
    special_title_ja: "戦時復興計画",
    special_desc_en: "Every resource below 3 rises to 3.",
    special_desc_ja: "3未満の資源がすべて3まで回復。",
    history_en:
      "The civil war is ongoing. This role represents the Nationalist side.",
    history_ja:
      "内戦は継続中です。この役割は反乱軍（ナショナリスト）側を表します。",
  },
  {
    name_en: "UK",
    name_ja: "イギリス",
    flag: "🇬🇧",
    ideology: Ideology.LIBERAL,
    econ: 8,
    mil: 6,
    pol: 7,
    dip: 7,
    special_code: "UK_BLOCKADE",
    special_title_en: "Naval Supremacy",
    special_title_ja: "ロイヤルネイビー海上封鎖",
    special_desc_en: "Grants +2 Diplomacy instantly.",
    special_desc_ja: "外交力を即座に+2増加。",
    history_en: "Global empire with massive financial and naval leverage.",
    history_ja: "広大な植民地と強大な海軍・経済力を誇る大英帝国。",
  },
  {
    name_en: "France",
    name_ja: "フランス",
    flag: "🇫🇷",
    ideology: Ideology.LIBERAL,
    econ: 6,
    mil: 5,
    pol: 5,
    dip: 6,
    special_code: "FRA_MAGINOT",
    special_title_en: "Maginot Fortification",
    special_title_ja: "マジノ線要塞防衛",
    special_desc_en: "Adds +3 defense in battle until the end of next round.",
    special_desc_ja: "次のラウンド終了まで、防衛戦で+3の強化。",
    history_en: "Democracy guarding Western Europe behind fortified lines.",
    history_ja: "欧州の平和を守る民主主義国、強固な防衛線を構築。",
  },
  {
    name_en: "USA",
    name_ja: "アメリカ",
    flag: "🇺🇸",
    ideology: Ideology.LIBERAL,
    econ: 9,
    mil: 4,
    pol: 6,
    dip: 5,
    special_code: "USA_AID",
    special_title_en: "Industrial Capacity",
    special_title_ja: "産業力の活用",
    special_desc_en: "Grants +3 Economy instantly.",
    special_desc_ja: "経済力を即座に+3増加。",
    history_en:
      "Economic colossus following isolationist policy until provoked.",
    history_ja: "世界最大の工業力と資源を持つ巨大民主主義国家。",
  },
  {
    name_en: "China",
    name_ja: "中国",
    flag: "🇨🇳",
    ideology: Ideology.LIBERAL,
    econ: 4,
    mil: 5,
    pol: 5,
    dip: 4,
    special_code: "CHN_GUERRILLA",
    special_title_en: "Guerrilla Mobilization",
    special_title_ja: "抗日全民族統一戦線",
    special_desc_en:
      "Adds +3 defense until the end of next round. Works while occupied: an occupied China regains independence at once.",
    special_desc_ja:
      "次のラウンド終了まで防衛戦で+3の強化。占領中でも使え、占領されていれば直ちに独立を回復。",
    history_en: "Resilient nation enduring foreign aggression.",
    history_ja: "広大な領土と不屈の民衆で侵略に抗う大国。",
  },
  {
    name_en: "Poland",
    name_ja: "ポーランド",
    flag: "🇵🇱",
    ideology: Ideology.LIBERAL,
    econ: 5,
    mil: 5,
    pol: 5,
    dip: 4,
    special_code: "POL_MOBILIZE",
    special_title_en: "General Mobilization",
    special_title_ja: "国民総動員令",
    special_desc_en: "Grants +3 Military but costs 1 Economy.",
    special_desc_ja: "軍事力+3、経済力-1。",
    history_en: "Caught between giants, determined to defend independence.",
    history_ja: "東西の軍事大国に挟まれた誇り高き中欧国家。",
  },
  {
    name_en: "Czech",
    name_ja: "チェコ",
    flag: "🇨🇿",
    ideology: Ideology.LIBERAL,
    econ: 5,
    mil: 5,
    pol: 5,
    dip: 4,
    special_code: "CZE_FORTIFY",
    special_title_en: "Sudeten Fortresses",
    special_title_ja: "ズデーテン要塞線",
    special_desc_en:
      "Grants +2 Military and +2 defense in battle until the end of next round.",
    special_desc_ja: "軍事力+2に加え、次のラウンド終了まで防衛戦で+2の強化。",
    history_en: "Advanced industrial democracy with formidable border forts.",
    history_ja: "高度な工業力と堅固な要塞を持つ中欧の民主主義国。",
  },
  {
    name_en: "USSR",
    name_ja: "ソ連",
    flag: "🇷🇺",
    ideology: Ideology.COMMUNIST,
    econ: 6,
    mil: 8,
    pol: 7,
    dip: 3,
    special_code: "USSR_ARMY",
    special_title_en: "Red Army Mass Mobilization",
    special_title_ja: "労農赤軍大増強",
    special_desc_en: "Grants +2 Military instantly.",
    special_desc_ja: "軍事力を即座に+2増加。",
    history_en: "Colossal communist union with vast industrial war machine.",
    history_ja: "共産主義の総本山、強大な赤軍と重工業を誇る。",
  },
  {
    name_en: "Turkey",
    name_ja: "トルコ",
    flag: "🇹🇷",
    ideology: Ideology.NEUTRAL,
    econ: 5,
    mil: 4,
    pol: 5,
    dip: 5,
    special_code: "TUR_BOSPHORUS",
    special_title_en: "Strait Control",
    special_title_ja: "海峡防備条約強化",
    special_desc_en:
      "For the rest of this round, Turkey gains +1 Economy each time any trade is accepted.",
    special_desc_ja:
      "このラウンドの間、どの国の貿易が承認されてもトルコは経済力+1。",
    history_en: "Guardian of the strategic Bosphorus straits.",
    history_ja: "東西の十字路に位置し、中立を守る要衝国家。",
  },
  {
    name_en: "Austria",
    name_ja: "オーストリア",
    flag: "🇦🇹",
    ideology: Ideology.NEUTRAL,
    econ: 4,
    mil: 3,
    pol: 3,
    dip: 4,
    special_code: "AUT_DIPLOMACY",
    special_title_en: "Habsburg Diplomacy",
    special_title_ja: "欧州協調伝統外交",
    special_desc_en: "Grants +2 Diplomacy instantly.",
    special_desc_ja: "外交力を即座に+2増加。",
    history_en: "Cultured central European nation facing annexation pressure.",
    history_ja: "ハプスブルクの伝統を継ぐが、合邦の危機に直面。",
  },
  {
    name_en: "Iran",
    name_ja: "イラン",
    flag: "🇮🇷",
    ideology: Ideology.NEUTRAL,
    econ: 4,
    mil: 3,
    pol: 4,
    dip: 4,
    special_code: "IRN_OIL",
    special_title_en: "Persian Oil Boom",
    special_title_ja: "油田国有・開発ブーム",
    special_desc_en: "Grants +3 Economy instantly.",
    special_desc_ja: "経済力を即座に+3増加。",
    history_en: "Strategic Middle Eastern state with vital petroleum reserves.",
    history_ja: "豊富な石油資源を持ち、列強の思惑が交差する。",
  },
];

export const RESOURCE_CAP = 15;

export interface RandomEventDef {
  code: string;
  name_en: string;
  name_ja: string;
  desc_en: string;
  desc_ja: string;
}

export const EVENT_DECK: RandomEventDef[] = [
  {
    code: "CRASH",
    name_en: "Stock Market Crash",
    name_ja: "世界恐慌・市場暴落",
    desc_en: "Global economic crisis: independent countries lose 1 economy.",
    desc_ja: "世界経済危機：独立国は経済力を1失います。",
  },
  {
    code: "TECH",
    name_en: "Industrial Innovation",
    name_ja: "産業技術革新",
    desc_en: "Nations with Economy ≥ 4 gain +1 Economy.",
    desc_ja: "経済力が4以上の国は経済が+1。",
  },
  {
    code: "PANDEMIC",
    name_en: "Global Flu Outbreak",
    name_ja: "世界的感染症の流行",
    desc_en: "Health crisis: independent countries lose 1 political power.",
    desc_ja: "感染症の流行：独立国は政治力を1失います。",
  },
  {
    code: "PEACE",
    name_en: "International Peace Treaty",
    name_ja: "国際平和軍縮機運",
    desc_en:
      "Diplomatic goodwill: independent countries gain 1 diplomatic influence.",
    desc_ja: "平和協調：独立国は外交力を1獲得します。",
  },
  {
    code: "WINTER",
    name_en: "Harsh Siberian Winter",
    name_ja: "歴史的厳冬の到来",
    desc_en: "Freezing fronts: Fascist and Communist nations lose 1 Military.",
    desc_ja: "極寒の冬: ファシストおよび共産主義国の軍事が-1。",
  },
  {
    code: "STRIKES",
    name_en: "General Labor Strikes",
    name_ja: "ゼネスト・労働争議",
    desc_en: "Social discontent: Liberal Democracies lose 1 Politics.",
    desc_ja: "自由主義民主主義国の政治が-1。",
  },
  {
    code: "COUP",
    name_en: "Coup D'etat Waves",
    name_ja: "クーデターの激化",
    desc_en:
      "Unstable states with Politics < 5 suffer political purges (-2 Politics).",
    desc_ja: "政治力が5未満の政情不安定国は政治が-2。",
  },
  {
    code: "OIL",
    name_en: "Great Petroleum Discovery",
    name_ja: "大油田の発見",
    desc_en: "A random active nation discovers rich oil fields (+2 Economy).",
    desc_ja: "ランダムな1国で大油田が発見され経済+2。",
  },
  {
    code: "SCANDAL",
    name_en: "Espionage Wiretap Scandal",
    name_ja: "国際盗聴スキャンダル",
    desc_en:
      "Diplomatic fallout: independent countries lose 1 diplomatic influence.",
    desc_ja: "外交不信：独立国は外交力を1失います。",
  },
  {
    code: "ARMS",
    name_en: "Great Arms Race",
    name_ja: "軍拡競争の激化",
    desc_en: "Heavily militarized states (Military > 5) gain +1 Military.",
    desc_ja: "軍事力が5より高い軍事大国は軍事がさらに+1。",
  },
];
