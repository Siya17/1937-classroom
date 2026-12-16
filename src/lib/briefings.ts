import { copy, type Copy } from "./presentation";

type Briefing = {
  home: Copy[];
  abroad: Copy[];
  sources: { name: string; url: string }[];
};

const spanishWar = {
  name: "USHMM · Spain",
  url: "https://encyclopedia.ushmm.org/content/en/article/spanish-civil-war",
};
const axis = {
  name: "USHMM · Axis",
  url: "https://encyclopedia.ushmm.org/content/en/article/axis-powers-in-world-war-ii",
};
const eastAsia = {
  name: "FRUS · Japan",
  url: "https://history.state.gov/historicaldocuments/frus1931-41v01/papers",
};
const nanjing = {
  name: "UNESCO · Nanjing (PDF)",
  url: "https://media.unesco.org/sites/default/files/webform/mow001/china_nanjing_en.pdf#page=1",
};
const appeasement = {
  name: "USHMM · Britain",
  url: "https://encyclopedia.ushmm.org/content/en/article/neville-chamberlain",
};
const treaties = {
  name: "FRUS · Treaties",
  url: "https://history.state.gov/historicaldocuments/frus1919Parisv13/ch12subch3",
};
const saadabad = {
  name: "FRUS · Saadabad",
  url: "https://history.state.gov/historicaldocuments/frus1949v06/d4",
};

// Historical context for the year as a whole, independent of the game rules.
export const briefings: Record<string, Briefing> = {
  Germany: {
    home: [
      copy(
        "Hitler and the Nazi Party ruled Germany as a dictatorship.",
        "ヒトラーとナチ党が独裁体制を敷いていた。",
      ),
      copy(
        "The regime had banned opposition parties and independent trade unions.",
        "政権は野党と独立した労働組合を禁止していた。",
      ),
      copy(
        "The Nuremberg Laws denied German Jews the full rights of citizens.",
        "ニュルンベルク法で、ドイツのユダヤ人は公民権を奪われた。",
      ),
      copy(
        "The Four Year Plan directed factories to prepare the economy for war.",
        "四カ年計画の下で、工場は戦争に備えた生産を求められた。",
      ),
    ],
    abroad: [
      copy(
        "German troops had returned to the Rhineland in 1936, breaking treaty commitments.",
        "1936年、ドイツは条約に違反してラインラントに再び軍を進駐させた。",
      ),
      copy(
        "Hitler wanted to bring independent Austria into Germany.",
        "ヒトラーは独立国オーストリアのドイツへの併合を目指した。",
      ),
      copy(
        "Germany backed Franco’s forces in the Spanish Civil War.",
        "スペイン内戦ではフランコ率いる反乱軍を支援した。",
      ),
      copy(
        "In November, Italy joined Germany and Japan in the Anti-Comintern Pact against international communism.",
        "11月、日独が国際共産主義運動に対抗して結んだ防共協定にイタリアが加わった。",
      ),
    ],
    sources: [
      {
        name: "USHMM · 1933–38",
        url: "https://encyclopedia.ushmm.org/content/en/timeline-group/holocaust/1933-1938",
      },
      {
        name: "Deutsches Historisches Museum",
        url: "https://www.dhm.de/lemo/kapitel/ns-regime/industrie-und-wirtschaft/vierjahresplan",
      },
      spanishWar,
      axis,
    ],
  },
  Japan: {
    home: [
      copy(
        "Emperor Hirohito was head of state. Cabinets governed in his name.",
        "昭和天皇が国家の元首であり、内閣は天皇の名の下で政治を行った。",
      ),
      copy(
        "In January, the army blocked Kazushige Ugaki’s attempt to form a cabinet.",
        "1月、陸軍の反対で宇垣一成は組閣を断念した。",
      ),
      copy(
        "An election in April showed that political parties still had a voice in the Diet.",
        "4月の総選挙では、政党が帝国議会でなお発言力を持つことが示された。",
      ),
      copy(
        "Fumimaro Konoe became prime minister in June, weeks before the crisis in China.",
        "6月に近衛文麿が首相に就任し、その数週間後に日中関係が急変した。",
      ),
    ],
    abroad: [
      copy(
        "Japan already ruled Korea and Taiwan and controlled Manchukuo in northeast China.",
        "日本は朝鮮と台湾を植民地支配し、中国東北部の満洲国を支配下に置いていた。",
      ),
      copy(
        "A clash at the Marco Polo Bridge near Beijing in July escalated into full-scale war with China.",
        "7月、北京郊外の盧溝橋での衝突が中国との全面戦争に発展した。",
      ),
      copy(
        "In November, Japanese forces took Shanghai after months of fighting.",
        "数か月に及ぶ戦闘の末、11月に日本軍は上海を占領した。",
      ),
      copy(
        "In December, Japanese troops captured Nanjing and massacred civilians and disarmed Chinese soldiers.",
        "12月、日本軍は南京を占領し、民間人や武装解除された中国兵を虐殺した。",
      ),
    ],
    sources: [
      {
        name: "国立国会図書館",
        url: "https://www.ndl.go.jp/modern/e/utility/chronology.html",
      },
      eastAsia,
      nanjing,
    ],
  },
  Italy: {
    home: [
      copy(
        "Mussolini governed as a Fascist dictator while Victor Emmanuel III remained king.",
        "国王はヴィットーリオ・エマヌエーレ3世だったが、ファシスト党のムッソリーニが独裁政治を行った。",
      ),
      copy(
        "Opposition parties were banned, and the regime controlled the press.",
        "野党は禁止され、政権は報道を統制していた。",
      ),
      copy(
        "The government pushed Italian firms to rely less on imported goods.",
        "政府は輸入品への依存を減らすよう国内企業に求めた。",
      ),
      copy(
        "Mussolini used the conquest of Ethiopia to promote his vision of an Italian empire.",
        "ムッソリーニはエチオピア征服を大々的に宣伝し、帝国建設を訴えた。",
      ),
    ],
    abroad: [
      copy(
        "Ethiopian resistance continued after Italy declared annexation in 1936.",
        "イタリアが1936年に併合を宣言した後も、エチオピアで抵抗が続いた。",
      ),
      copy(
        "The Rome–Berlin Axis of 1936 brought Mussolini closer to Hitler.",
        "1936年に成立したローマ・ベルリン枢軸により、独伊両国の関係が深まった。",
      ),
      copy(
        "Italy sent troops to support Franco in the Spanish Civil War.",
        "スペイン内戦ではフランコ側を支援するために派兵した。",
      ),
      copy(
        "In November, Italy joined Japan and Germany in the Anti-Comintern Pact.",
        "11月、イタリアは日独防共協定に参加した。",
      ),
    ],
    sources: [
      {
        name: "USHMM · Italy",
        url: "https://encyclopedia.ushmm.org/content/en/article/italy",
      },
      axis,
      spanishWar,
    ],
  },
  Spain: {
    home: [
      copy(
        "A military uprising in July 1936 had split Spain into two warring camps.",
        "1936年7月の軍事反乱を機に、スペインは二つの陣営に分かれて内戦に突入した。",
      ),
      copy(
        "The elected Republic still held Madrid, although its government had moved to Valencia.",
        "共和国政府はバレンシアに移転したが、首都マドリードは共和国側が守っていた。",
      ),
      copy(
        "General Franco led the Nationalists, who sought to overthrow the Republic.",
        "フランコ将軍が率いる反乱軍は共和国の打倒を目指した。",
      ),
      copy(
        "In May, groups on the Republican side fought each other in Barcelona.",
        "5月、バルセロナでは共和国側の勢力同士が衝突した。",
      ),
    ],
    abroad: [
      copy(
        "Britain and France supported an agreement to keep foreign powers out of the war.",
        "英仏は外国の介入を防ぐため、スペイン内戦への不干渉協定を支持した。",
      ),
      copy(
        "Germany and Italy signed the agreement but still gave Franco military aid.",
        "独伊は協定に署名しながらも、フランコ側に軍事援助を与えた。",
      ),
      copy(
        "The Soviet Union backed the Republic, and volunteers from abroad joined the International Brigades.",
        "ソ連は共和国側を支援し、各国の義勇兵は国際旅団に参加した。",
      ),
      copy(
        "In April, German and Italian aircraft bombed Guernica, killing hundreds of civilians.",
        "4月、ドイツとイタリアの航空機がゲルニカを爆撃し、数百人の民間人が亡くなった。",
      ),
    ],
    sources: [
      spanishWar,
      {
        name: "International Brigade Memorial Trust",
        url: "https://international-brigades.org.uk/uncategorized/spanish-civil-war-timeline/",
      },
    ],
  },
  UK: {
    home: [
      copy(
        "George VI was crowned in May after his brother Edward VIII gave up the throne.",
        "兄エドワード8世の退位を受け、5月にジョージ6世の戴冠式が行われた。",
      ),
      copy(
        "Neville Chamberlain succeeded Stanley Baldwin as prime minister that month.",
        "同じ月、ボールドウィンに代わってチェンバレンが首相に就任した。",
      ),
      copy(
        "Memories of the First World War made many voters wary of another European conflict.",
        "第一次世界大戦の記憶から、多くの有権者がヨーロッパでの再戦を恐れていた。",
      ),
      copy(
        "The government was spending more on defence as Germany rearmed.",
        "ドイツの再軍備を受け、政府は国防費を増やしていた。",
      ),
    ],
    abroad: [
      copy(
        "Britain had to balance its European commitments with the demands of ruling a global empire.",
        "英国はヨーロッパの安全保障と、世界各地の植民地統治の両方を抱えていた。",
      ),
      copy(
        "Chamberlain hoped that concessions to Hitler could prevent another war.",
        "チェンバレンはヒトラーへの譲歩で次の戦争を防げると考えた。",
      ),
      copy(
        "Critics such as Winston Churchill warned that Germany was growing stronger.",
        "チャーチルらは、ドイツの力が増していると警告した。",
      ),
      copy(
        "Britain and France backed non-intervention in Spain despite German and Italian involvement.",
        "独伊がスペイン内戦に介入する中でも、英仏は不干渉政策を支持した。",
      ),
    ],
    sources: [
      {
        name: "GOV.UK",
        url: "https://www.gov.uk/government/history/past-prime-ministers/neville-chamberlain",
      },
      appeasement,
      {
        name: "Royal Archives",
        url: "https://www.royal.uk/royal-archives-coronation",
      },
      spanishWar,
    ],
  },
  France: {
    home: [
      copy(
        "Léon Blum led the Popular Front government at the start of 1937.",
        "1937年初め、ブルムが人民戦線内閣を率いていた。",
      ),
      copy(
        "A wave of strikes in 1936 had strengthened workers’ bargaining power.",
        "1936年に広がったストライキで労働者の交渉力が高まった。",
      ),
      copy(
        "New laws gave workers two weeks of paid holiday and a 40-hour working week.",
        "新しい法律で、労働者に年2週間の有給休暇と週40時間労働が認められた。",
      ),
      copy(
        "Blum resigned in June after the Senate refused him extra powers to deal with the financial crisis.",
        "財政危機に対処する特別な権限を上院が認めず、ブルムは6月に辞任した。",
      ),
    ],
    abroad: [
      copy(
        "Germany had moved troops into the Rhineland, across the French border, in 1936.",
        "1936年、ドイツはフランスと国境を接するラインラントに軍を進駐させた。",
      ),
      copy(
        "France wanted British support before confronting Germany.",
        "フランスはドイツと対立する前に英国の支持を確保したいと考えた。",
      ),
      copy(
        "France had promised assistance to Czechoslovakia, a democracy in Central Europe.",
        "フランスは中欧の民主国家チェコスロバキアに援助を約束していた。",
      ),
      copy(
        "Civil war divided neighbouring Spain, but France joined Britain in backing non-intervention.",
        "隣国スペインで内戦が続く中、フランスは英国とともに不干渉を支持した。",
      ),
    ],
    sources: [
      {
        name: "Assemblée nationale · 1936",
        url: "https://www.assemblee-nationale.fr/dyn/histoire/il-y-a-90-ans-le-front-populaire-et-les-lois-sociales-de-la-republique",
      },
      {
        name: "Assemblée nationale · 1918–45",
        url: "https://www2.assemblee-nationale.fr/decouvrir-l-assemblee/juniors/histoire/1918-1945-de-l-entre-deux-guerres-a-l-effondrement-de-la-iiie-republique",
      },
      appeasement,
      spanishWar,
    ],
  },
  USA: {
    home: [
      copy(
        "Franklin D. Roosevelt began his second term as president in January.",
        "1月、フランクリン・ローズヴェルト大統領の2期目が始まった。",
      ),
      copy(
        "The New Deal put unemployed Americans to work on public projects.",
        "ニューディール政策は公共事業を通じて失業者に仕事を提供した。",
      ),
      copy(
        "Many families were still recovering from the Great Depression.",
        "多くの家庭では世界恐慌による生活への打撃がまだ残っていた。",
      ),
      copy(
        "A new recession began in May, and factories cut production again.",
        "5月に再び景気後退が始まり、工場は生産を縮小した。",
      ),
    ],
    abroad: [
      copy(
        "Many Americans wanted to keep the United States out of wars overseas.",
        "多くの国民が海外の戦争に巻き込まれることを避けたいと考えた。",
      ),
      copy(
        "The United States had stayed outside the League of Nations since its founding.",
        "米国は国際連盟の発足当初から加盟を見送っていた。",
      ),
      copy(
        "The 1937 Neutrality Act restricted trade with countries at war, including those in civil wars.",
        "1937年の中立法は、内戦を含む戦争の当事国との貿易を制限した。",
      ),
      copy(
        "Neither China nor Japan formally declared war, so Roosevelt chose not to apply the law to their conflict.",
        "日中双方が正式な宣戦布告をしなかったため、ローズヴェルトは両国に中立法を適用しなかった。",
      ),
    ],
    sources: [
      {
        name: "Library of Congress",
        url: "https://www.loc.gov/classroom-materials/new-deal/",
      },
      {
        name: "Federal Reserve History",
        url: "https://www.federalreservehistory.org/essays/recession-of-1937-38",
      },
      {
        name: "US Office of the Historian",
        url: "https://history.state.gov/milestones/1921-1936/neutrality-acts",
      },
    ],
  },
  China: {
    home: [
      copy(
        "Chiang Kai-shek led the Nationalist government in Nanjing at the start of the year.",
        "年初、蔣介石が南京の国民政府を率いていた。",
      ),
      copy(
        "Regional leaders still held considerable power outside the capital.",
        "首都から離れた地域では、地方の有力者が依然として大きな力を持っていた。",
      ),
      copy(
        "The Nationalists and Communists had spent years fighting each other.",
        "国民党と共産党は長年、内戦を続けてきた。",
      ),
      copy(
        "In 1937 the two parties formed a united front to resist Japan, despite deep mistrust.",
        "1937年、両党は互いに強い不信感を抱えながらも、対日抗戦のために第二次国共合作に踏み切った。",
      ),
    ],
    abroad: [
      copy(
        "Japan already controlled Manchuria in the northeast through the state of Manchukuo.",
        "日本はすでに満洲国を通じて中国東北部を支配していた。",
      ),
      copy(
        "Fighting near Beijing in July spread into a full-scale war with Japan.",
        "7月に北京近郊で始まった戦闘は、日本との全面戦争に拡大した。",
      ),
      copy(
        "Shanghai, a major port and industrial centre, fell to Japan in November.",
        "11月、貿易港で工業の中心地でもあった上海が日本軍の手に落ちた。",
      ),
      copy(
        "The government moved inland. In December, Japanese troops captured Nanjing and massacred civilians and disarmed soldiers.",
        "国民政府は内陸へ移転した。12月に日本軍が南京を占領し、民間人や武装解除された兵士を虐殺した。",
      ),
    ],
    sources: [
      {
        name: "Columbia University",
        url: "https://afe.easia.columbia.edu/main_pop/kpct/kp_1900-1950.htm",
      },
      {
        name: "US Office of the Historian",
        url: "https://history.state.gov/milestones/1945-1952/chinese-rev",
      },
      eastAsia,
      nanjing,
    ],
  },
  Poland: {
    home: [
      copy(
        "Poland had regained independence in 1918 after more than a century of partition.",
        "ポーランドは100年以上にわたる分割統治を経て、1918年に独立を回復した。",
      ),
      copy(
        "The political camp of Józef Piłsudski still governed after his death in 1935.",
        "1935年にピウスツキが死去した後も、その政治勢力が政権を握っていた。",
      ),
      copy(
        "Most people lived in the countryside, where farms often provided little income.",
        "人口の大半が農村で暮らし、農業から得られる収入は少ないことが多かった。",
      ),
      copy(
        "In 1937 the government launched the Central Industrial District to create factories and jobs.",
        "1937年、政府は工場と雇用を増やすため中央工業地帯の建設に着手した。",
      ),
    ],
    abroad: [
      copy(
        "Germany lay to the west and the Soviet Union to the east.",
        "西にはドイツ、東にはソ連という大国があった。",
      ),
      copy(
        "Warsaw signed a non-aggression pact with the Soviet Union in 1932.",
        "ポーランドは1932年にソ連と不可侵条約を結んだ。",
      ),
      copy(
        "A similar declaration with Germany followed in 1934 as Poland tried to avoid taking sides.",
        "一方に偏らないように、1934年にはドイツとも不可侵宣言を交わした。",
      ),
      copy(
        "The new port at Gdynia gave Polish exporters a Baltic route independent of the Free City of Danzig.",
        "グディニャ港の開発で、自由都市ダンツィヒを経由せずにバルト海から輸出できるようになった。",
      ),
    ],
    sources: [
      {
        name: "IPN · Poland",
        url: "https://eng.ipn.gov.pl/en/brief-history-of-poland",
      },
      {
        name: "IPN · Foreign policy",
        url: "https://eng.ipn.gov.pl/en/digital-resources/articles/7189%2CPolish-foreign-policy-in-the-1930s.html",
      },
    ],
  },
  Czech: {
    home: [
      copy(
        "President Edvard Beneš headed a parliamentary democracy based in Prague.",
        "プラハを首都とする議会制民主国家で、ベネシュが大統領を務めていた。",
      ),
      copy(
        "Czechs and Slovaks shared the republic with Germans, Hungarians, Ruthenians and other communities.",
        "チェコ人、スロバキア人のほか、ドイツ人、ハンガリー人、ルシン人などが暮らしていた。",
      ),
      copy(
        "Much of the country’s industry was concentrated in the western Czech lands.",
        "工業の多くは西部のチェコ地方に集中していた。",
      ),
      copy(
        "The Depression hit export industries in German-speaking border towns especially hard.",
        "世界恐慌はドイツ語を話す人が多い国境の町で、輸出産業に特に大きな打撃を与えた。",
      ),
    ],
    abroad: [
      copy(
        "The Sudeten German Party pressed for greater autonomy in border regions.",
        "ズデーテン・ドイツ人党は国境地域での自治拡大を求めた。",
      ),
      copy(
        "Hitler encouraged the party’s demands, putting pressure on Prague.",
        "ヒトラーは同党の要求を後押しし、チェコスロバキア政府に圧力をかけた。",
      ),
      copy(
        "France was a key ally on which the republic relied for protection.",
        "共和国は安全保障の面で主要な同盟国フランスを頼りにしていた。",
      ),
      copy(
        "Under the 1935 treaty, Soviet help depended on France also coming to the republic’s aid.",
        "1935年の条約では、ソ連による援助はフランスも援助に加わることが条件だった。",
      ),
    ],
    sources: [
      {
        name: "USHMM · Czechoslovakia",
        url: "https://encyclopedia.ushmm.org/content/en/article/czechoslovakia",
      },
      {
        name: "Library of Congress (PDF)",
        url: "https://tile.loc.gov/storage-services/master/frd/frdcstdy/cz/czechoslovakiaco00gawd/czechoslovakiaco00gawd.pdf#page=76",
      },
      treaties,
    ],
  },
  USSR: {
    home: [
      copy(
        "Joseph Stalin dominated the Communist Party and the Soviet government.",
        "スターリンが共産党とソ連政府を掌握していた。",
      ),
      copy(
        "Five-year plans channelled investment into heavy industry.",
        "五カ年計画の下で、投資は重工業に集中した。",
      ),
      copy(
        "Forced collectivization had brought most farming under state direction.",
        "農業の強制的な集団化により、農業の大部分が国家の指導下に入った。",
      ),
      copy(
        "The Great Terror intensified in 1937. Mass arrests and executions reached ordinary citizens as well as officials.",
        "1937年に大粛清が激化し、政府関係者だけでなく一般市民も大量に逮捕・処刑された。",
      ),
    ],
    abroad: [
      copy(
        "Nazi Germany opposed communism and sought to expand eastward.",
        "ナチス・ドイツは共産主義に敵対し、東方への領土拡大を目指した。",
      ),
      copy(
        "The Soviet Union had joined the League of Nations in 1934 to pursue collective security.",
        "ソ連は集団安全保障を求めて1934年に国際連盟に加盟した。",
      ),
      copy(
        "Moscow signed mutual assistance treaties with France and Czechoslovakia in 1935.",
        "1935年、ソ連はフランス、チェコスロバキアとそれぞれ相互援助条約を結んだ。",
      ),
      copy(
        "In Spain, the Soviet Union aided the Republic while Germany and Italy backed Franco.",
        "スペインでは独伊がフランコ側を支援する一方、ソ連は共和国側を支援した。",
      ),
    ],
    sources: [
      {
        name: "Library of Congress",
        url: "https://www.loc.gov/exhibits/archives/intn",
      },
      treaties,
      spanishWar,
    ],
  },
  Turkey: {
    home: [
      copy(
        "Mustafa Kemal Atatürk was president of the republic founded in 1923.",
        "1923年に成立した共和国で、ムスタファ・ケマル・アタテュルクが大統領を務めていた。",
      ),
      copy(
        "The Republican People’s Party dominated political life under one-party rule.",
        "共和人民党による一党支配が続いていた。",
      ),
      copy(
        "Women had gained the right to vote in national elections in 1934 and entered parliament in 1935.",
        "女性は1934年に国政選挙の参政権を得て、1935年に初めて女性議員が誕生した。",
      ),
      copy(
        "In 1937 Turkey wrote the principle of secular government into its constitution.",
        "1937年、宗教と政治を分離する世俗主義の原則が憲法に明記された。",
      ),
    ],
    abroad: [
      copy(
        "The Turkish Straits linked Black Sea ports to the Mediterranean.",
        "トルコ海峡は黒海の港と地中海を結ぶ通り道だった。",
      ),
      copy(
        "The 1936 Montreux Convention gave Turkey greater control over passage through the straits.",
        "1936年のモントルー条約で、海峡の通航に対するトルコの権限が拡大した。",
      ),
      copy(
        "The Balkan Pact linked Turkey with Greece, Romania and Yugoslavia.",
        "バルカン協商を通じてギリシャ、ルーマニア、ユーゴスラビアと協力していた。",
      ),
      copy(
        "In July, Turkey signed the Saadabad non-aggression pact with Iran, Iraq and Afghanistan.",
        "7月、イラン、イラク、アフガニスタンと不可侵を約束するサーダーバード条約を結んだ。",
      ),
    ],
    sources: [
      {
        name: "Türkiye · Ministry of Culture",
        url: "https://www.ktb.gov.tr/EN-103908/biography-of-ataturk.html",
      },
      {
        name: "Türkiye · Foreign Ministry",
        url: "https://www.mfa.gov.tr/turkish-foreign-policy-during-ataturks-era.en.mfa",
      },
      saadabad,
    ],
  },
  Austria: {
    home: [
      copy(
        "Austria remained an independent country with its capital in Vienna.",
        "オーストリアはウィーンを首都とする独立国だった。",
      ),
      copy(
        "Chancellor Kurt Schuschnigg headed an authoritarian government.",
        "シュシュニック首相が権威主義的な政権を率いていた。",
      ),
      copy(
        "Only the Fatherland Front could operate as a legal political party.",
        "政党としての活動が認められていたのは祖国戦線だけだった。",
      ),
      copy(
        "Austrian Nazis had killed the previous chancellor, Engelbert Dollfuss, in a failed coup in 1934.",
        "1934年、オーストリアのナチ党員がクーデターを企て、失敗したが前首相ドルフスを殺害した。",
      ),
    ],
    abroad: [
      copy(
        "Hitler wanted Austria to join Germany in a union known as the Anschluss.",
        "ヒトラーは「アンシュルス」と呼ばれるオーストリアのドイツへの併合を目指した。",
      ),
      copy(
        "Germany formally recognized Austrian sovereignty in a 1936 agreement.",
        "ドイツは1936年の協定で、オーストリアの主権を正式に認めた。",
      ),
      copy(
        "Italy had defended Austrian independence, but Mussolini was now drawing closer to Hitler.",
        "かつて独立を支持したイタリアのムッソリーニは、ヒトラーに接近していた。",
      ),
      copy(
        "By late 1937, Vienna had few foreign partners willing to resist German pressure.",
        "1937年末には、ドイツの圧力に対抗してくれる国はほとんど残っていなかった。",
      ),
    ],
    sources: [
      {
        name: "USHMM · Austria",
        url: "https://encyclopedia.ushmm.org/content/en/article/nazi-territorial-aggression-the-anschluss",
      },
    ],
  },
  Iran: {
    home: [
      copy(
        "Reza Shah Pahlavi had concentrated political authority in Tehran.",
        "レザー・シャー・パフラヴィーは首都テヘランに政治権力を集中させた。",
      ),
      copy(
        "The government expanded schools and trained staff for a growing civil service.",
        "政府は学校を増やし、拡大する行政機構を担う人材を育成した。",
      ),
      copy(
        "Construction crews were building a railway between the Caspian Sea and the Persian Gulf.",
        "カスピ海とペルシャ湾を結ぶイラン縦貫鉄道の建設が進んでいた。",
      ),
      copy(
        "Taxes on everyday goods such as tea and sugar helped pay for the railway.",
        "茶や砂糖など、日用品への課税が鉄道の建設費を支えた。",
      ),
    ],
    abroad: [
      copy(
        "In 1935 the government asked foreign countries to use the name Iran instead of Persia.",
        "1935年、政府は諸外国にペルシャに代えてイランという国名を使うよう求めた。",
      ),
      copy(
        "The British-controlled Anglo-Iranian Oil Company held a major oil concession in the south.",
        "英国が支配するアングロ・イラニアン石油会社が南部の重要な石油利権を保有していた。",
      ),
      copy(
        "Trade with Germany grew as Iran sought alternatives to dependence on Britain and the Soviet Union.",
        "英国とソ連への依存を減らそうとする中で、ドイツとの貿易が拡大した。",
      ),
      copy(
        "In July, Iran hosted Turkey, Iraq and Afghanistan for the signing of the Saadabad Pact in Tehran.",
        "7月、テヘランでイラン、トルコ、イラク、アフガニスタンがサーダーバード条約に調印した。",
      ),
    ],
    sources: [
      {
        name: "Encyclopaedia Iranica · Economy",
        url: "https://www.iranicaonline.org/articles/fiscal-system-v-pahlavi-period/",
      },
      {
        name: "Encyclopaedia Iranica · Germany",
        url: "https://www.iranicaonline.org/articles/germany-i/",
      },
      saadabad,
    ],
  },
};
