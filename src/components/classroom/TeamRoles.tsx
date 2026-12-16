import { SymbolIcon } from "./Symbols";
import { useState } from "react";
import { api } from "@/lib/client";
import { stoppedBetweenRounds } from "@/lib/classroom";
import type { RoomView } from "@/lib/view";
import { copy, text, countryName, type Lang } from "@/lib/presentation";

export const leads = (v: RoomView) =>
  v.devices?.some((d) => d.id === v.deviceId && d.leader) ?? false;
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
  const students = view.devices ?? [],
    canAssign = view.teacher || leads(view),
    s = view.state;
  const lobby = s.phase === "LOBBY",
    movable = lobby || s.phase === "PAUSED" || stoppedBetweenRounds(s);
  const [pin, setPin] = useState("");
  type Student = (typeof students)[number];
  const label = (d: Student) =>
    d.nickname || L("Student ", "生徒 ") + (students.indexOf(d) + 1);
  const members = (country: string) =>
    students.filter((d) => d.country === country);
  const ready = students.filter((d) => d.practiceDone).length;
  async function change(body: Record<string, unknown>, message: string) {
    if (!confirm(message)) return;
    setError("");
    setSaving(true);
    setPin("");
    try {
      const result = await api<{ pin?: string }>({ room: view.room, ...body });
      if (result.pin) setPin(result.pin);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : L("Check the roster and try again.", "名簿を確認してください。"),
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
          L("Student roster", "参加者名簿") +
          " · " +
          students.length +
          (lobby
            ? " · " +
              L("Practice", "練習") +
              " " +
              ready +
              "/" +
              students.length
            : "")
        ) : (
          <>
            {leads(view) && <SymbolIcon id="leader" />}{" "}
            {leads(view) ? L("Leader", "リーダー") : L("Teammate", "メンバー")}{" "}
            · {students.filter((d) => d.id === view.deviceId).map(label)} ·{" "}
            {canAssign ? L("Transfer", "交代") : L("Team", "チーム")}
          </>
        )}
      </summary>
      <p>
        {view.teacher
          ? movable
            ? L(
                "Move or swap students here. Offers and points stay with each country. Students may remember earlier talks.",
                "移動・交換できます。提案と得点は各国に残ります。移動前の交渉を覚えている場合があります。",
              )
            : L(
                "Use + Seat to increase capacity during play. Pause to move or swap students.",
                "プレイ中でも「定員＋1」で空席を追加できます。移動や交換には一時停止が必要です。",
              )
          : L(
              "Everyone can review choices. Only the leader submits.",
              "全員が行動を確認できます。確定はリーダーだけです。",
            )}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {pin && (
        <aside className="notice">
          <p>
            {L(
              "Privately give this student their five-minute PIN. On the new phone, scan the classroom QR and choose ‘Replacing a lost device?’. The previous phone will sign out.",
              "本人だけに5分間有効な暗証番号を伝えてください。新しい端末で教室のQRを読み「端末を交換する場合」を選びます。古い端末はログアウトします。",
            )}
          </p>
          <strong>{pin}</strong>{" "}
          <button onClick={() => setPin("")}>{L("Hide", "非表示")}</button>
        </aside>
      )}
      {view.teams
        .filter((t) => view.teacher || t.country === view.country)
        .map((t) => {
          const team = members(t.country),
            cap = t.capacity ?? 3,
            country = t.country,
            title = countryName(country, lang);
          return (
            <section className="seat-list" key={country}>
              <strong>
                {title} · {team.length}/{cap}
              </strong>
              {view.teacher &&
                [1, -1].map(
                  (delta) =>
                    (movable || delta > 0) &&
                    cap + delta >= Math.max(3, team.length) &&
                    cap + delta <= 25 && (
                      <button
                        key={delta}
                        disabled={saving}
                        onClick={() =>
                          change(
                            { op: "capacity", country, capacity: cap + delta },
                            title + " → " + (cap + delta) + "?",
                          )
                        }
                      >
                        {delta > 0
                          ? L("+ Seat", "定員＋1")
                          : L("− Seat", "定員−1")}
                      </button>
                    ),
                )}
              {team.map((d) => {
                const key = {
                  country,
                  deviceId: d.id,
                  assignment: d.assignment,
                };
                return (
                  <div className="seat-row" key={d.id}>
                    <span>
                      {label(d)}{" "}
                      {d.leader && (
                        <>
                          <SymbolIcon id="leader" /> {L("Leader", "リーダー")}
                        </>
                      )}{" "}
                      {lobby && d.practiceDone && L("✓ Ready", "✓ 練習済み")}
                    </span>
                    {canAssign && !d.leader && (
                      <button
                        disabled={saving}
                        onClick={() =>
                          change(
                            {
                              op: "transfer",
                              country,
                              deviceId: d.id,
                              assignment: view.assignment,
                            },
                            L(
                              "Make " +
                                label(d) +
                                " the leader of " +
                                title +
                                "?",
                              label(d) +
                                "を" +
                                title +
                                "のリーダーにしますか？",
                            ),
                          )
                        }
                      >
                        {L("Make leader", "リーダーにする")}
                      </button>
                    )}
                    {view.teacher && movable && (
                      <select
                        aria-label={
                          L("Move or swap ", "移動・交換 ") + label(d)
                        }
                        value=""
                        disabled={saving}
                        onChange={(e) => {
                          const [destination, swapId] =
                              e.target.value.split("|"),
                            swap = students.find((m) => m.id === swapId);
                          if (destination)
                            void change(
                              {
                                op: "move",
                                ...key,
                                destination,
                                swapId,
                                swapAssignment: swap?.assignment,
                              },
                              label(d) +
                                " → " +
                                countryName(destination, lang) +
                                (swap
                                  ? "\n" + label(swap) + " → " + title
                                  : "") +
                                "?",
                            );
                        }}
                      >
                        <option value="">
                          {L("Move or swap…", "移動・交換…")}
                        </option>
                        {s.countries
                          .filter((c) => c.name !== country)
                          .map((c) => {
                            const dest = members(c.name),
                              to = countryName(c.name, lang);
                            return (
                              <optgroup key={c.name} label={to}>
                                {(lobby || team.length > 1) &&
                                  dest.length <
                                    (view.teams.find(
                                      (t) => t.country === c.name,
                                    )?.capacity ?? 3) && (
                                    <option value={c.name}>→ {to}</option>
                                  )}
                                {dest.map((m) => (
                                  <option
                                    key={m.id}
                                    value={c.name + "|" + m.id}
                                  >
                                    ⇄ {label(m)} · {to}
                                  </option>
                                ))}
                              </optgroup>
                            );
                          })}
                      </select>
                    )}
                    {view.teacher && (
                      <button
                        disabled={saving}
                        onClick={() =>
                          change(
                            { op: "replacement", ...key },
                            L(
                              "Issue a private recovery PIN for ",
                              "端末交換の暗証番号を発行しますか？ ",
                            ) +
                              label(d) +
                              "?",
                          )
                        }
                      >
                        {L("Replace phone", "端末交換")}
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}
    </details>
  );
}
