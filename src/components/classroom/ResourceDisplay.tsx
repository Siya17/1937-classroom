import { SymbolIcon } from "./Symbols";
import {
  RESOURCE_INFO,
  text,
  type Lang,
  type Resource,
} from "@/lib/presentation";
import type { Country } from "@/lib/classroom";
export default function ResourceDisplay({
  country,
  lang,
  explain = false,
  showVictoryPoints = true,
}: {
  country: Country;
  lang: Lang;
  explain?: boolean;
  showVictoryPoints?: boolean;
}) {
  return (
    <dl className="resource-grid">
      {(Object.keys(RESOURCE_INFO) as Resource[])
        .filter((key) => showVictoryPoints || key !== "vp")
        .map((key) => (
          <div key={key} className={"resource resource-" + key}>
            <dt>
              <span aria-hidden="true">
                <SymbolIcon id={key} />
              </span>{" "}
              {lang === "dual" ? (
                <>
                  {RESOURCE_INFO[key].en}
                  <span className="translation" lang="ja">
                    {RESOURCE_INFO[key].ja}
                  </span>
                </>
              ) : (
                text(lang, RESOURCE_INFO[key])
              )}
            </dt>
            <dd>{country[key]}</dd>
            {explain && <p>{text(lang, RESOURCE_INFO[key].meaning)}</p>}
          </div>
        ))}
    </dl>
  );
}
