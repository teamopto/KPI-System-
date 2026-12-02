import { useState } from "react";
import { useApp } from "../lib/app.tsx";
import { backend } from "../lib/backend.ts";
import { isEscalated, pct, personWeek, rosterFor, weekRow } from "../lib/scoring.ts";
import { ROLE_LABEL, STATUS_LABEL } from "../lib/types.ts";
import { closesAt, fmtDateTime, isLate } from "../lib/weeks.ts";
import EntryPanel from "./EntryPanel.tsx";

export default function Roster() {
  const { snap, week, actor, run } = useApp();
  const [open, setOpen] = useState<string | null>(null);

  const rows = rosterFor(snap, week).map((p) => ({ pw: personWeek(snap, p, week), esc: isEscalated(snap, p, week) }));
  const count = { green: 0, yellow: 0, red: 0, blank: 0 };
  let short = 0, handed = 0, checked = 0;
  for (const { pw } of rows) {
    count[pw.status]++;
    if (pw.hours != null && pw.hours < pw.floor) short++;
    if (pw.check) { handed += pw.check.handed_in; checked += pw.check.checked_on_time; }
  }
  const wk = weekRow(snap, week);
  const rules = rows[0]?.pw.rules ?? snap.rules;

  const lock = () => {
    if (!confirm(`Lock this week? Nobody can change its numbers until it's unlocked.`)) return;
    run(async () => {
      const w = await backend.ensureWeek(week, snap.rules, actor);
      await backend.update("week", w.id, { locked_at: new Date().toISOString(), locked_by: actor, updated_by: actor });
    }, "Week locked");
  };
  const unlock = () => {
    if (!wk || !confirm("Unlock this week so its numbers can be edited again?")) return;
    run(() => backend.update("week", wk.id, { locked_at: null, locked_by: null, updated_by: actor }), "Week unlocked");
  };

  return (
    <section>
      <div className="strip">
        <div><span className="n ok">{count.green}</span><span className="k">on track</span></div>
        <div><span className="n warn">{count.yellow}</span><span className="k">watch</span></div>
        <div>
          <span className="n bad">{count.red}</span>
          <span className="k">off track{short ? ` · ${short} under hours` : ""}</span>
        </div>
        <div><span className={"n" + (count.blank ? " bad" : "")}>{count.blank}</span><span className="k">not logged (counts as a miss)</span></div>
        <div>
          <span className={"n" + (handed && checked < handed ? " bad" : "")}>{handed ? `${checked} / ${handed}` : "—"}</span>
          <span className="k">tasks checked on time by leads</span>
        </div>
      </div>

      <div className="toolbar">
        {wk?.locked_at ? (
          <div className="banner lock">
            <span>🔒 Locked {fmtDateTime(wk.locked_at)}{wk.locked_by ? ` by ${wk.locked_by}` : ""}. Numbers are read-only.</span>
            <button className="btn sm line" onClick={unlock}>Unlock</button>
          </div>
        ) : (
          <span className="note">
            {isLate(week)
              ? `Entries closed ${fmtDateTime(closesAt(week).toISOString())}. Edits still save but are marked late in the change log.`
              : `Entries close ${fmtDateTime(closesAt(week).toISOString())}.`}
          </span>
        )}
        <span className="sep" />
        {!wk?.locked_at && <button className="btn sm line" onClick={lock}>Lock week</button>}
      </div>

      {rows.map(({ pw, esc }) => {
        const p = pw.person;
        const fillW = Math.min(100, ((pw.hours ?? 0) / rules.hoursBarMax) * 100);
        const notch = Math.min(100, (pw.floor / rules.hoursBarMax) * 100);
        return (
          <button key={p.id} className={"row " + pw.status} onClick={() => setOpen(p.id)}>
            <span className="who">
              <strong>{p.short_name}</strong>
              <span>{p.title || ROLE_LABEL[p.role]}</span>
            </span>
            <span className="chips">
              {pw.lines.length === 0 && <span className="chip none">timesheet only</span>}
              {pw.lines.map((l) => {
                const p = l.entry?.planned ?? 0;
                if (!l.entry || !p) return <span key={l.client.id} className="chip none">{l.client.code} —</span>;
                const open = p - l.entry.completed;
                return (
                  <span key={l.client.id} style={{ display: "contents" }}>
                    <span className="chip" title={`${l.client.code}: ${l.entry.completed} of ${p} planned tasks completed`}>
                      <b>{l.entry.completed}/{p}</b> {l.client.code} <b className={"lvl " + l.level}>{pct(l.completion)}</b>
                    </span>
                    {open > 0 && <span className="chip rev">{open} not done</span>}
                    {l.entry.reverted > 0 && <span className="chip warn">{l.entry.reverted} reverted</span>}
                    {l.entry.additional > 0 && <span className="chip">{l.entry.additional} additional</span>}
                  </span>
                );
              })}
              {pw.check && pw.check.handed_in > 0 && (
                <span className="chip"><b>{pw.check.checked_on_time}/{pw.check.handed_in}</b> checked</span>
              )}
              {esc && <span className="chip flag">2nd red week · raise at IDS</span>}
            </span>
            <span className="hours">
              <span className="track">
                <span className={"fill" + (pw.hours != null && pw.hours < pw.floor ? " short" : "")} style={{ width: fillW + "%" }} />
                <span className="notch" style={{ left: notch + "%" }} />
              </span>
              <small>{pw.hours != null ? `${pw.hours} hrs logged` : "no hours yet"}{pw.floor !== rules.hoursFloor ? ` · min ${pw.floor}` : ""}</small>
            </span>
            <span className="pct">
              {pct(pw.shown)}
              <small>{pw.checks != null ? "completion / checks" : "tasks completed"}</small>
            </span>
            <span className={"pill " + pw.status}>{STATUS_LABEL[pw.status]}</span>
          </button>
        );
      })}
      <p className="legend">
        Tap anyone to enter or change their week. The bar shows hours logged; the notch is the {rules.hoursFloor}-hour minimum.
      </p>

      {open && <EntryPanel personId={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
