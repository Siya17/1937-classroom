import { INITIAL_COUNTRIES } from "./gameEngine";
import type { State, Event, Country } from "./classroom";
import { BUILD_RULES } from "./rules";

// Geographic anchors are distinct from spread-out emblem positions.
// Longitude, latitude, emblem x/y in the 1000 × 350 atlas, enamel, crest motif.
export const atlas: Record<
  string,
  [number, number, number, number, string, string]
> = {
  UK: [
    -0.13,
    51.5,
    314,
    51,
    "#264e8c",
    "M4 17h16M5 14 3 6l6 4 3-7 3 7 6-4-2 8Z",
  ],
  Japan: [
    139.7,
    35.7,
    929,
    172,
    "#ae3641",
    "M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  ],
  USA: [
    -77,
    38.9,
    119,
    185,
    "#266d91",
    "M12 2l3 7h7l-6 5 2 7-6-4-6 4 2-7-6-5h7Z",
  ],
  China: [
    118.8,
    32,
    803,
    193,
    "#aa4728",
    "M4 19h16M6 16h12L12 5zM12 2v4M4 11h16M9 16v3m6-3v3",
  ],
  USSR: [
    37.6,
    55.75,
    683,
    49,
    "#943739",
    "M3 21h18M7 18v-5l5-5 5 5v5M12 8V2M5 8l-2-3m16 3 2-3M9 18h6",
  ],
  Germany: [
    13.4,
    52.5,
    434,
    36,
    "#3a4a55",
    "M3 4l9 5 9-5-2 8-7 8-7-8Z M12 9v10M4 9l8 4 8-4",
  ],
  Poland: [
    21,
    52.2,
    553,
    30,
    "#99435b",
    "M12 3v18M12 10Q5 10 4 4q-2 12 8 13 10-1 8-13-1 6-8 6",
  ],
  Czech: [
    14.4,
    50.1,
    551,
    99,
    "#266876",
    "M3 18h18M5 18V6l4 4 3-7 3 7 4-4v12M10 18v-4h4v4",
  ],
  France: [
    2.35,
    48.86,
    287,
    112,
    "#344995",
    "M4 21h16M6 20Q12 13 12 2q0 11 6 18M8 14h8M9 10h6",
  ],
  Spain: [
    -3.7,
    40.4,
    307,
    194,
    "#b46221",
    "M4 20h16V6h-4v5h-2V4h-4v7H8V6H4Z M10 20v-5h4v5",
  ],
  Italy: [
    12.5,
    41.9,
    386,
    227,
    "#337551",
    "M2 18h20M4 15V9l8-5 8 5v6M8 11v4m4-4v4m4-4v4",
  ],
  Austria: [
    16.37,
    48.21,
    461,
    162,
    "#735583",
    "M9 17V5l10-2v11M9 17a3 2 0 1 1-6 0 3 2 0 1 1 6 0M19 14a3 2 0 1 1-6 0 3 2 0 1 1 6 0",
  ],
  Turkey: [
    32.86,
    39.93,
    559,
    193,
    "#973746",
    "M16 3a9 9 0 1 0 4 14A8 8 0 0 1 16 3ZM18 7v5m-2-2h5",
  ],
  Iran: [
    51.4,
    35.7,
    689,
    178,
    "#007768",
    "M12 2l9 10-9 10-9-10ZM12 7l4 5-4 5-4-5Z",
  ],
};

export type Site =
  "econ" | "mil" | "pol" | "dip" | "trade" | "alliance" | "industry";
export function citySites(s: State, c: Country) {
  const sites = new Map<Site, number>();
  const add = (site: Site, seq: number) => {
    if (!sites.has(site)) sites.set(site, seq);
  };
  if ((INITIAL_COUNTRIES.find((d) => d.name_en === c.name)?.econ ?? 0) >= 9)
    add("industry", 0);
  for (const e of s.events) {
    const change = e.changes?.find((x) => x.country === c.name);
    if (change) {
      const { before, after } = change;
      if (after.econ >= 9 && after.econ > before.econ)
        add("industry", e.sequence);
      const rule = BUILD_RULES[e.command?.action ?? ""];
      if (
        e.actor === c.name &&
        e.command?.type === "ORDER" &&
        rule &&
        after[rule.gain] > before[rule.gain]
      )
        add(rule.gain, e.sequence);
      if (e.command?.action === "REBUILD" && after.econ > before.econ)
        add("econ", e.sequence);
    }
    const p = agreement(s, e);
    if (p && [p.from, p.to].includes(c.name))
      add(p.kind === "TRADE" ? "trade" : "alliance", e.sequence);
  }
  return sites;
}
export function agreement(s: State, e: Event) {
  return !e.visibleTo && e.command?.type === "ACCEPT"
    ? s.proposals.find(
        (p) => p.id === e.command?.proposalId && p.status === "ACCEPTED",
      )
    : undefined;
}
export function mapRoutes(s: State, viewer?: string) {
  const deals = s.events.flatMap((e) => {
    const p = agreement(s, e);
    return p &&
      e.round === s.round &&
      (!viewer || p.to === viewer || p.from === viewer)
      ? [{ ...p, sequence: e.sequence }]
      : [];
  });
  const held = viewer
    ? s.proposals
        .filter(
          (p) =>
            p.status === "PENDING" && (p.to === viewer || p.from === viewer),
        )
        .map((p) => ({ ...p, sequence: 0 }))
    : [];
  return [...deals, ...held];
}
