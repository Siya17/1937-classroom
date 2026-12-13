import type { Lang } from "@/lib/presentation";

export default function LanguagePicker({
  lang,
  onChange,
}: {
  lang: Lang;
  onChange: (value: Lang) => void;
}) {
  return (
    <nav aria-label={lang === "ja" ? "言語" : "Language"}>
      {(["en", "ja"] as const).map((code) => (
        <button
          type="button"
          key={code}
          lang={code}
          aria-pressed={lang === code}
          onClick={() => onChange(code)}
        >
          {code === "en" ? "English" : "日本語"}
        </button>
      ))}
    </nav>
  );
}
