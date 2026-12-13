import { SymbolIcon } from "./Symbols";
import { tensionZone, TENSION, CALM_MAX, RISING_MAX } from "@/lib/rules";
import { copy, text, type Lang } from "@/lib/presentation";

// Status colours are fixed in the design system. Each zone also has a glyph and
// a word, so colour is never the only signal.
const ZONES = {
  CALM: {
    glyph: "✓",
    colour: "#0aac23",
    label: copy("Calm", "落ち着いている"),
  },
  RISING: {
    glyph: "▲",
    colour: "#fbb315",
    label: copy("Rising", "高まっている"),
  },
  DANGER: {
    glyph: "⚠",
    colour: "#f18a59",
    label: copy("Dangerous", "危険"),
  },
  WAR: {
    glyph: "✖",
    colour: "#dc3c3d",
    label: copy("General war", "全面戦争"),
  },
};

/** The shared world-tension gauge: 0 to 10, with the calm and danger limits marked. */
export default function TensionMeter({
  tension,
  generalWar,
  lang,
  large = false,
}: {
  tension: number;
  generalWar: boolean;
  lang: Lang;
  large?: boolean;
}) {
  const zone = ZONES[tensionZone(tension, generalWar)],
    name = text(lang, copy("World tension", "世界の緊張度"));
  return (
    <div className={"tension" + (large ? " tension-large" : "")}>
      <div className="tension-head">
        <span>
          <SymbolIcon id="tension" /> {name}
        </span>
        <strong>
          {tension} / {TENSION.max}
        </strong>
        <span className="tension-zone" style={{ color: zone.colour }}>
          <span aria-hidden="true">{zone.glyph}</span>{" "}
          <span style={{ color: "var(--text)" }}>{text(lang, zone.label)}</span>
        </span>
      </div>
      <div
        className="meter tension-track"
        role="meter"
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={TENSION.max}
        aria-valuenow={tension}
        aria-valuetext={`${tension} / ${TENSION.max}, ${text(lang, zone.label)}`}
      >
        <span
          style={{
            width: `${(tension / TENSION.max) * 100}%`,
            background: zone.colour,
          }}
        />
        <i style={{ left: `${((CALM_MAX + 0.5) / TENSION.max) * 100}%` }} />
        <i style={{ left: `${((RISING_MAX + 0.5) / TENSION.max) * 100}%` }} />
      </div>
    </div>
  );
}
