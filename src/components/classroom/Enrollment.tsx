import { ItemValue, Crest } from "./Symbols";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ServerError } from "@/lib/client";
import { INITIAL_COUNTRIES } from "@/lib/gameEngine";
import {
  countryName,
  goals,
  text,
  copy,
  localizeError,
  type Lang,
} from "@/lib/presentation";
import { portrait } from "@/lib/portrait";

type Roster = {
  room: string;
  open: boolean;
  existingOnly: boolean;
  returning: boolean;
  seats: { country: string; count: number; capacity: number }[];
};
export default function Enrollment({
  room,
  setRoom,
  linked,
  lang,
}: {
  room: string;
  setRoom: (v: string) => void;
  linked: boolean;
  lang: Lang;
}) {
  const router = useRouter(),
    key = room.trim().toUpperCase(),
    valid = /^[A-Z0-9-]{3,20}$/.test(key);
  const [roster, setRoster] = useState<Roster>(),
    [busy, setBusy] = useState(false),
    [name, setName] = useState(""),
    [error, setError] = useState(""),
    [failed, setFailed] = useState(""),
    [tick, reload] = useState(0),
    [selected, select] = useState("");
  const current = roster?.room === key ? roster : undefined;
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  useEffect(() => {
    if (!valid) return;
    let live = true;
    async function refresh() {
      try {
        const r = await api<Roster>({ op: "roster", room: key });
        if (!live) return;
        setRoster({ ...r, room: key });
        setFailed("");
        if (r.returning) router.replace("/dashboard/" + key);
      } catch {
        if (live) setFailed(key);
      }
    }
    const timer = setTimeout(refresh, linked ? 0 : 400),
      poll = setInterval(refresh, 6500);
    return () => {
      live = false;
      clearTimeout(timer);
      clearInterval(poll);
    };
  }, [valid, key, linked, tick, router]);
  async function join(country?: string, pin?: string) {
    if (busy) return;
    select(country ?? "");
    setBusy(true);
    setError("");
    try {
      const storage = "seat-" + key;
      let seatKey = crypto.randomUUID() as string;
      try {
        seatKey = localStorage.getItem(storage) || seatKey;
        localStorage.setItem(storage, seatKey);
      } catch {}
      await api({
        op: pin ? "restore" : "enroll",
        name: pin ? undefined : name.trim(),
        country,
        room: key,
        code: pin,
        seatKey,
      });
      try {
        localStorage.removeItem(storage);
      } catch {}
      router.push("/dashboard/" + key);
    } catch (e) {
      setBusy(false);
      reload((t) => t + 1);
      setError(
        e instanceof ServerError
          ? localizeError(e.message, lang)
          : L(
              "Check your connection and try again.",
              "通信を確認して再試行してください。",
            ),
      );
    }
  }
  return (
    <section className="card enrollment" id="join-classroom">
      <h2>
        {current
          ? L("Choose your country", "担当国を選ぼう")
          : L("Join a classroom", "授業に参加")}
      </h2>
      {(!linked || failed === key || !valid) && (
        <label>
          {L("Classroom code", "ルームコード")}
          <input
            name="room"
            value={room}
            disabled={busy}
            onChange={(e) => setRoom(e.target.value)}
            autoCapitalize="characters"
          />
        </label>
      )}
      {valid && failed === key && (
        <p role="alert">
          {L(
            "Check the classroom code and connection.",
            "ルームコードと接続を確認してください。",
          )}
        </p>
      )}
      {current?.returning ? (
        <a className="button" href={"/dashboard/" + key}>
          {L("Return to your country", "自分の国に戻る")}
        </a>
      ) : current?.open ? (
        <>
          <p>
            {current.existingOnly
              ? L(
                  "The game has started. Join a participating team with a free seat.",
                  "ゲームは始まっています。空席のある参加チームを選んでください。",
                )
              : L(
                  "Choose the same country as your teammates. The first to join leads.",
                  "仲間と同じ国を選ぼう。最初の人がリーダーです。",
                )}
          </p>
          <label>
            {L("Nickname", "ニックネーム")}
            <input
              name="nickname"
              maxLength={24}
              value={name}
              disabled={busy}
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
              autoComplete="off"
            />
          </label>
          {current.seats.some((t) => t.count > 0) && (
            <div className="find-team">
              <small>{L("Find your teammates", "仲間を探す")}</small>
              {current.seats
                .filter((t) => t.count > 0)
                .map((t) => (
                  <button
                    key={t.country}
                    type="button"
                    onClick={() => {
                      const node = document.getElementById("seat-" + t.country);
                      node?.scrollIntoView({ block: "center" });
                      node?.focus({ preventScroll: true });
                    }}
                  >
                    {countryName(t.country, lang)} · {t.count}/{t.capacity}
                  </button>
                ))}
            </div>
          )}
          <div className="country-grid">
            {INITIAL_COUNTRIES.filter(
              (c) =>
                !current.existingOnly ||
                current.seats.some((t) => t.country === c.name_en),
            ).map((c) => {
              const id = c.name_en,
                { count, capacity } = current.seats.find(
                  (t) => t.country === id,
                ) ?? { count: 0, capacity: 3 },
                full = count >= capacity;
              const goal = goals({ name: id }),
                strongest = (["econ", "mil", "pol", "dip"] as const).reduce(
                  (a, b) => (c[b] > c[a] ? b : a),
                );
              return (
                <article
                  key={id}
                  id={"seat-" + id}
                  tabIndex={-1}
                  data-country={id}
                  className={
                    "illustrated" + (selected === id ? " selected" : "")
                  }
                >
                  <div className="engraving" style={portrait(id)}>
                    <span>
                      <i className="seat-pips" aria-hidden="true">
                        {Array.from(
                          { length: Math.min(capacity, 6) },
                          (_, i) => (
                            <i key={i} data-full={i < count} />
                          ),
                        )}
                      </i>
                      {count}/{capacity} ·{" "}
                      {full ? L("Full", "満員") : L("Open", "空きあり")}
                    </span>
                  </div>
                  <h3>
                    <Crest name={id} />
                    {L(countryName(id, "en"), countryName(id, "ja"))}
                  </h3>
                  <strong>
                    <ItemValue display="label" id={strongest} lang={lang}>
                      {c[strongest]}
                    </ItemValue>
                  </strong>
                  <p className="item-line">
                    {text(lang, copy("Goal", "目標"))}{" "}
                    <ItemValue
                      display={goal.resource === strongest ? "icon" : "label"}
                      id={goal.resource}
                      lang={lang}
                    >
                      {goal.target}
                    </ItemValue>
                    {goal.target === 8 && (
                      <ItemValue display="label" id="mil" lang={lang}>
                        5
                      </ItemValue>
                    )}
                  </p>
                  {selected === id && error && (
                    <p role="alert" className="error">
                      {error}
                    </p>
                  )}
                  <button
                    className="primary"
                    aria-label={
                      (full
                        ? L("Full", "満員")
                        : count
                          ? L("Join team", "チームに参加")
                          : L("Lead country", "リーダーになる")) +
                      " · " +
                      countryName(id, lang)
                    }
                    disabled={busy || !name.trim() || full}
                    onClick={() => join(id)}
                  >
                    {full
                      ? L("Full", "満員")
                      : busy && selected === id
                        ? L("Joining…", "参加中…")
                        : count
                          ? L("Join team", "チームに参加")
                          : L("Lead country", "リーダーになる")}
                  </button>
                </article>
              );
            })}
          </div>
        </>
      ) : current ? (
        <p>
          {L(
            "This classroom is closed to new students. Ask your teacher for help.",
            "新規参加の受付は終了しました。先生に相談してください。",
          )}
        </p>
      ) : valid ? (
        <p>{L("Looking for your classroom…", "教室を検索中…")}</p>
      ) : null}
      {current && (
        <details>
          <summary>
            {L("Replacing a lost device?", "端末を交換する場合")}
          </summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              join(undefined, String(new FormData(e.currentTarget).get("pin")));
            }}
          >
            <label>
              {L(
                "Ask the teacher for your one-time PIN",
                "先生から受け取った一時暗証番号",
              )}
              <input
                name="pin"
                required
                inputMode="numeric"
                pattern="[0-9]{8}"
              />
            </label>
            {!selected && error && <p role="alert">{error}</p>}
            <button disabled={busy}>
              {L("Restore my seat", "元の席に戻る")}
            </button>
          </form>
        </details>
      )}
    </section>
  );
}
