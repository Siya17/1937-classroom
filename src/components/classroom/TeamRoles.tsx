import { useState } from "react";
import { api } from "@/lib/client";
import type { RoomView } from "@/lib/view";
import { copy, text, countryName, type Lang } from "@/lib/presentation";

export const leads = (v: RoomView) =>
  v.devices?.some((d) => d.id === v.deviceId && d.leader) ?? false;
export function deviceLabel(id: string) {
  return id.slice(0, 6).toUpperCase();
}

export default function TeamRoles({
  view,
  lang,
  refresh,
}: {
  view: RoomView;
  lang: Lang;
  refresh: () => Promise<unknown>;
}) {
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  const canAssign = view.teacher || leads(view);
  async function assign(country: string, deviceId: string) {
    if (
      !confirm(
        L(
          "Make device " +
            deviceLabel(deviceId) +
            " the leader of " +
            countryName(country, "en") +
            "?",
          "端末 " +
            deviceLabel(deviceId) +
            " を" +
            countryName(country, "ja") +
            "のリーダーにしますか？",
        ),
      )
    )
      return;
    setSaving(true);
    setError("");
    try {
      await api({ op: "transfer", room: view.room, country, deviceId });
    } catch {
      setError(
        L(
          "Check who leads before trying again.",
          "現在のリーダーを確認してください。",
        ),
      );
    } finally {
      await refresh();
      setSaving(false);
    }
  }
  return (
    <details className="role-panel">
      <summary>
        {view.teacher ? (
          L("Team leaders", "各国のリーダー")
        ) : (
          <>
            {leads(view) ? L("Leader", "リーダー") : L("Teammate", "メンバー")}{" "}
            · {deviceLabel(view.deviceId ?? "")} ·{" "}
            {canAssign ? L("Transfer", "交代") : L("Team", "チーム")}
          </>
        )}
      </summary>
      <p>
        {L(
          "Only the leader submits. Match the device number on your teammate’s screen before passing control.",
          "操作を確定できるのはリーダーだけです。交代時は相手の端末番号を確認してください。",
        )}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {view.teams
        .filter((t) => view.teacher || t.country === view.country)
        .map((t) => (
          <div className="controls" key={t.country}>
            <strong>{countryName(t.country, lang)}</strong>
            {view.devices
              ?.filter((d) => d.country === t.country)
              .map((d) =>
                d.leader || !canAssign ? (
                  <span key={d.id}>
                    {deviceLabel(d.id)}{" "}
                    {d.leader && L("· Leader", "・リーダー")}
                  </span>
                ) : (
                  <button
                    type="button"
                    key={d.id}
                    disabled={saving}
                    onClick={() => assign(t.country, d.id)}
                  >
                    {L("Make leader", "リーダーにする")} · {deviceLabel(d.id)}
                  </button>
                ),
              )}
          </div>
        ))}
    </details>
  );
}
