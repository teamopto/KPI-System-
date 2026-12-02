import { Fragment, useState } from "react";
import { useApp, readLocal, writeLocal } from "../lib/app.tsx";
import { assignedIn, completionOf, levelOf, pct, personWeek, rulesFor } from "../lib/scoring.ts";
import { STATUS_LABEL, type Client, type Person } from "../lib/types.ts";
import { currentWeek, fmtShort, mondaysBetween } from "../lib/weeks.ts";

export default function History({ onOpenWeek }: { onOpenWeek: (w: string) => void }) {
  const { snap } = useApp();
  const [byClient, setByClient] = useState(readLocal("kpi-history-clients") !== "off");
  const now = currentWeek();
  const first = [now, ...snap.weeks.map((w) => w.start_date)].sort()[0];
  const weeks = mondaysBetween(first, now);

  // Everyone active, plus anyone who has history even if they've since left.
  const withData = new Set([...snap.timesheets, ...snap.entries, ...snap.checks].map((r) => r.person_id));
  const people: Person[] = snap.people
    .filter((p) => (p.active && p.role !== "owner") || withData.has(p.id))
    .sort((a, b) => a.sort_order - b.sort_order);

  // Each person's clients: anything they logged in these weeks, plus current assignments.
  const weekIds = new Set(snap.weeks.filter((w) => weeks.includes(w.start_date)).map((w) => w.id));
  const clientsOf = (p: Person): Client[] => {
    const ids = new Set([
      ...snap.entries.filter((e) => e.person_id === p.id && weekIds.has(e.week_id) && e.planned > 0).map((e) => e.client_id),
      ...snap.assignments.filter((a) => a.person_id === p.id && assignedIn(a, now)).map((a) => a.client_id),
    ]);
    return snap.clients.filter((c) => ids.has(c.id)).sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code));
  };
  const clientCell = (p: Person, c: Client, w: string) => {
    const wk = snap.weeks.find((x) => x.start_date === w);
    const e = wk && snap.entries.find((x) => x.week_id === wk.id && x.person_id === p.id && x.client_id === c.id);
    const v = e ? completionOf(e) : null;
    const lvl = levelOf(v, rulesFor(snap, w));
    return (
      <td key={w} title={e ? `${c.code}: ${e.completed} of ${e.planned} completed` : `${c.code}: nothing logged`}>
        <span className={"tag sub " + lvl}>{v == null ? "—" : pct(v)}</span>
      </td>
    );
  };

  return (
    <section>
      <h2 className="sec">Task completion week by week</h2>
      <p className="lede">
        A blank cell means nothing was logged. One weak week is normal; two in a row is a conversation.
        Each week is scored with the targets that applied that week. Click a week to open it.
      </p>
      <p>
        <label>
          <input
            type="checkbox" checked={byClient}
            onChange={(e) => { setByClient(e.target.checked); writeLocal("kpi-history-clients", e.target.checked ? null : "off"); }}
          />{" "}
          Show each client under the person
        </label>
      </p>
      <div className="scroll">
        <table className="grid history">
          <thead>
            <tr>
              <th>Person</th>
              {weeks.map((w) => (
                <th key={w}>
                  <button className="linkish" style={{ color: "#fff" }} onClick={() => onOpenWeek(w)}>{fmtShort(w)}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {people.map((p) => {
              let prevRed = false;
              const clients = byClient ? clientsOf(p) : [];
              return (
                <Fragment key={p.id}>
                <tr className={clients.length > 1 ? "has-clients" : ""}>
                  <td>{p.short_name}{!p.active && <span className="note"> (left)</span>}</td>
                  {weeks.map((w) => {
                    const pw = personWeek(snap, p, w);
                    const twoRed = pw.status === "red" && prevRed;
                    prevRed = pw.status === "red";
                    const label = pw.status === "blank" ? "—" : pw.shown == null ? (pw.hours + "h") : pct(pw.shown);
                    return (
                      <td key={w} title={`${STATUS_LABEL[pw.status]}${pw.hours != null ? ` · ${pw.hours} hrs` : ""}`}>
                        <span className={"tag " + pw.status}>{label}{twoRed ? " ‼" : ""}</span>
                        <span className="sr-only"> {STATUS_LABEL[pw.status]}{twoRed ? ", second red week in a row" : ""}</span>
                      </td>
                    );
                  })}
                </tr>
                {clients.length > 1 && clients.map((c) => (
                  <tr key={c.id} className="client-row">
                    <td>{c.code}</td>
                    {weeks.map((w) => clientCell(p, c, w))}
                  </tr>
                ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="legend">
        Green: on track. Yellow: watch. Red: off track (including under the hours minimum). ‼ marks a second Red week in a row.
        Client rows show that client's own completion (completed ÷ planned); the person's row is the overall
        score and status. Hover a cell for details.
      </p>
    </section>
  );
}
