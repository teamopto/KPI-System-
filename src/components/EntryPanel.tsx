import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../lib/app.tsx";
import { backend } from "../lib/backend.ts";
import { checksOf, completionOf, levelOf, pct, personWeek, statusOf, weekRow } from "../lib/scoring.ts";
import { ROLE_LABEL, STATUS_LABEL, type Client } from "../lib/types.ts";
import { addDays, fmtDateTime, fmtWeek, closesAt, isLate } from "../lib/weeks.ts";
import FieldGuide from "./FieldGuide.tsx";

type LineForm = { planned: string; completed: string; reverted: string; additional: string };
const BLANK: LineForm = { planned: "", completed: "", reverted: "", additional: "" };
const toStr = (v: number | null | undefined) => (v == null ? "" : String(v));
const int = (s: string) => (s.trim() === "" ? 0 : Number(s));
const isInt = (s: string) => s.trim() === "" || /^\d+$/.test(s.trim());

export default function EntryPanel({ personId, onClose }: { personId: string; onClose: () => void }) {
  const { snap, week, actor, run } = useApp();
  const person = snap.people.find((p) => p.id === personId)!;
  const pw = useMemo(() => personWeek(snap, person, week), [snap, person, week]);
  const wk = weekRow(snap, week);
  const locked = !!wk?.locked_at;
  const late = isLate(week);
  const showChecks = person.role === "lead" || !!pw.check;

  const [extra, setExtra] = useState<Client[]>([]);
  const [lines, setLines] = useState<Record<string, LineForm>>(() =>
    Object.fromEntries(pw.lines.map((l) => [l.client.id, {
      planned: toStr(l.entry?.planned), completed: toStr(l.entry?.completed), reverted: toStr(l.entry?.reverted),
      additional: toStr(l.entry?.additional),
    }])),
  );
  const [hours, setHours] = useState(toStr(pw.hours));
  const [handed, setHanded] = useState(toStr(pw.check?.handed_in));
  const [checked, setChecked] = useState(toStr(pw.check?.checked_on_time));
  const [saving, setSaving] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const allLines = [
    ...pw.lines.map((l) => ({ client: l.client, hint: l.hint, entry: l.entry })),
    ...extra.map((c) => ({ client: c, hint: null, entry: undefined })),
  ];
  const otherClients = snap.clients
    .filter((c) => c.active && !allLines.some((l) => l.client.id === c.id))
    .sort((a, b) => a.sort_order - b.sort_order);

  // ---------------------------------------------------------- live maths
  const errors: string[] = [];
  const badLines = new Set<string>();
  let planned = 0, completed = 0;
  const perClient: { code: string; completion: number | null }[] = [];
  for (const l of allLines) {
    const f = lines[l.client.id] ?? BLANK;
    if (![f.planned, f.completed, f.reverted, f.additional].every(isInt)) { badLines.add(l.client.id); continue; }
    const p = int(f.planned), c = int(f.completed);
    if (c > p) { badLines.add(l.client.id); continue; }
    planned += p; completed += c;
    if (p > 0) perClient.push({ code: l.client.code, completion: completionOf({ planned: p, completed: c }) });
  }
  if (badLines.size) errors.push("Whole numbers only, and Completed can't be more than Planned.");
  const hoursNum = hours.trim() === "" ? null : Number(hours);
  const hoursBad = hoursNum != null && (isNaN(hoursNum) || hoursNum < 0 || hoursNum > 80);
  if (hoursBad) errors.push("Hours must be between 0 and 80.");
  const checksBad = showChecks && (!isInt(handed) || !isInt(checked) || int(checked) > int(handed));
  if (checksBad) errors.push("Checked on time can't be more than the tasks handed in.");

  const r = pw.rules;
  const completion = completionOf({ planned, completed });
  const checks = showChecks ? checksOf(int(handed), int(checked)) : null;
  const status = hoursBad ? "blank" : statusOf(hoursNum, completion, checks, pw.floor, r);
  const prevRed = personWeek(snap, person, addDays(week, -7)).status === "red";

  const warnings: string[] = [];
  if (hoursNum == null) warnings.push(`No hours yet. The week shows as "not logged" until hours are in.`);
  else if (!hoursBad && hoursNum < pw.floor) warnings.push(`Under ${pw.floor} hours, so the week is off track whatever the completion score.`);
  if (!badLines.size && planned > completed) {
    const n = planned - completed;
    warnings.push(`${n} planned task${n === 1 ? " was" : "s were"} not approved by Friday end of shift. ${n === 1 ? "It counts" : "They count"} against the score.`);
  }
  for (const l of allLines) {
    const f = lines[l.client.id];
    if (!l.hint || !f || f.planned.trim() === "" || badLines.has(l.client.id)) continue;
    const p = int(f.planned);
    if (p < l.hint.min) warnings.push(`${l.client.code} has fewer than its usual ${l.hint.min} tasks planned. Worth asking where the hours went.`);
    if (p > l.hint.cap) warnings.push(`${l.client.code} has more than ${l.hint.cap} tasks planned. Check whether small fixes should be merged.`);
  }
  if (checks != null && checks < 1) {
    const n = int(handed) - int(checked);
    warnings.push(`${n} task${n === 1 ? "" : "s"} went unchecked past the cutoff. Name them at L10.`);
  }
  if (status === "red" && prevRed) warnings.push("Second Red week in a row. Open an IDS item.");

  const setLine = (id: string, k: keyof LineForm, v: string) =>
    setLines((s) => ({ ...s, [id]: { ...(s[id] ?? BLANK), [k]: v } }));

  // ---------------------------------------------------------- save
  const save = async () => {
    setSaving(true);
    const ok = await run(async () => {
      const w = await backend.ensureWeek(week, snap.rules, actor);
      for (const l of allLines) {
        const f = lines[l.client.id];
        const typed = f && (f.planned + f.completed + f.reverted + f.additional).trim() !== "";
        if (!typed && !l.entry) continue;
        await backend.upsert("entry", {
          week_id: w.id, person_id: person.id, client_id: l.client.id,
          planned: int(f?.planned ?? ""), completed: int(f?.completed ?? ""), reverted: int(f?.reverted ?? ""),
          additional: int(f?.additional ?? ""),
          updated_by: actor,
        }, ["week_id", "person_id", "client_id"]);
      }
      if (hoursNum != null || pw.timesheet) {
        await backend.upsert("timesheet", {
          week_id: w.id, person_id: person.id, hours: hoursNum == null ? null : Math.round(hoursNum * 10) / 10,
          source: "manual", updated_by: actor,
        }, ["week_id", "person_id"]);
      }
      if (showChecks && ((handed + checked).trim() !== "" || pw.check)) {
        await backend.upsert("lead_check", {
          week_id: w.id, person_id: person.id, handed_in: int(handed), checked_on_time: int(checked), updated_by: actor,
        }, ["week_id", "person_id"]);
      }
    }, `Saved ${person.short_name}'s week`);
    setSaving(false);
    if (ok) onClose();
  };

  const numInput = (label: string, value: string, set: (v: string) => void, invalid = false, step = "1") => (
    <input
      className="num-in" type="number" inputMode={step === "1" ? "numeric" : "decimal"} min={0} step={step}
      aria-label={label} aria-invalid={invalid} value={value} disabled={locked}
      onChange={(e) => set(e.target.value)}
    />
  );

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="panel" role="dialog" aria-modal="true" aria-labelledby="pname">
        <header>
          <div>
            <h2 id="pname">{person.name}</h2>
            <p>{person.title || ROLE_LABEL[person.role]} · {fmtWeek(week)}</p>
          </div>
          <button ref={closeRef} onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="body">
          {locked && <div className="banner lock" style={{ marginBottom: 12 }}>🔒 This week is locked. Unlock it on the roster to make changes.</div>}
          {!locked && late && (
            <div className="banner late" style={{ marginBottom: 12 }}>
              Entries for this week closed {fmtDateTime(closesAt(week).toISOString())}. You can still save; the change is marked late in the change log.
            </div>
          )}
          <table className="ftable">
            <thead>
              <tr><th>Client</th><th>Planned</th><th>Completed</th><th>Reverted</th><th>Additional</th></tr>
            </thead>
            <tbody>
              {allLines.map((l) => {
                const f = lines[l.client.id] ?? BLANK;
                const bad = badLines.has(l.client.id);
                return (
                  <tr key={l.client.id} className={bad ? "bad" : ""}>
                    <td>
                      {l.client.code}
                      <small>{l.hint ? `aim for ${l.hint.min}–${l.hint.cap} tasks` : "as needed"}</small>
                    </td>
                    <td>{numInput(`${l.client.code} tasks planned`, f.planned, (v) => setLine(l.client.id, "planned", v), bad)}</td>
                    <td>{numInput(`${l.client.code} tasks completed`, f.completed, (v) => setLine(l.client.id, "completed", v), bad)}</td>
                    <td>{numInput(`${l.client.code} times reverted`, f.reverted, (v) => setLine(l.client.id, "reverted", v), bad)}</td>
                    <td>{numInput(`${l.client.code} additional tasks`, f.additional, (v) => setLine(l.client.id, "additional", v), bad)}</td>
                  </tr>
                );
              })}
              {!locked && otherClients.length > 0 && (
                <tr>
                  <td colSpan={5}>
                    <label className="note">
                      Worked on another client this week?{" "}
                      <select
                        className="field" style={{ width: "auto", display: "inline-block" }} value=""
                        onChange={(e) => {
                          const c = snap.clients.find((x) => x.id === e.target.value);
                          if (c) setExtra((x) => [...x, c]);
                        }}
                      >
                        <option value="">Add a client…</option>
                        {otherClients.map((c) => <option key={c.id} value={c.id}>{c.code}{c.name && c.name !== c.code ? ` · ${c.name}` : ""}</option>)}
                      </select>
                    </label>
                  </td>
                </tr>
              )}
              {showChecks && (
                <>
                  <tr className={checksBad ? "bad" : ""}>
                    <td>Tasks handed in to you<small>before your cutoff, checked by Friday end of shift</small></td>
                    <td>{numInput("Tasks handed in to you", handed, setHanded, checksBad)}</td>
                    <td>{numInput("Tasks checked on time", checked, setChecked, checksBad)}</td>
                    <td colSpan={2} />
                  </tr>
                  <tr className="sub"><td /><td><small>handed in</small></td><td><small>checked on time</small></td><td colSpan={2} /></tr>
                </>
              )}
              <tr>
                <td>Hours logged<small>{pw.floor} minimum</small></td>
                <td>{numInput("Hours logged this week", hours, setHours, hoursBad, "0.5")}</td>
                <td colSpan={3} />
              </tr>
            </tbody>
          </table>

          <div className="live" aria-live="polite">
            <div><b>{pct(completion)}</b><span>tasks completed</span></div>
            {showChecks && <div><b>{pct(checks)}</b><span>checked on time</span></div>}
            <div><b>{hoursNum != null && !hoursBad ? hoursNum : "—"}</b><span>hours logged</span></div>
            {perClient.length > 1 && perClient.map((c) => (
              <div key={c.code}><b className={levelOf(c.completion, r)}>{pct(c.completion)}</b><span>{c.code}</span></div>
            ))}
            <div><b className={status}>{STATUS_LABEL[status]}</b><span>week status</span></div>
          </div>

          {(errors.length > 0 || warnings.length > 0) && (
            <ul className="warnings">
              {errors.map((e) => <li key={e} className="err">{e}</li>)}
              {warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
          <FieldGuide />
          <p className="note" style={{ marginTop: 10 }}>
            Score = Completed ÷ Planned. Target {pct(r.qualityGreen)}. Reverted and Additional are shown, not scored.
          </p>
        </div>
        <footer>
          {!locked && (
            <button className="btn" onClick={save} disabled={saving || errors.length > 0}>
              {saving ? "Saving…" : "Save week"}
            </button>
          )}
          <button className="btn line" onClick={onClose}>{locked ? "Close" : "Cancel"}</button>
          <span className="note">
            {actor === "Unknown" ? "Pick your name at the top so the change log shows who saved." : `Saving as ${actor}`}
          </span>
        </footer>
      </aside>
    </>
  );
}
