import { useEffect, useState } from "react";
import { useApp } from "../lib/app.tsx";
import { backend, friendly } from "../lib/backend.ts";
import type { AuditRow } from "../lib/types.ts";
import { closesAt, fmtDateTime, fmtShort } from "../lib/weeks.ts";

const WHAT: Record<string, string> = {
  entry: "Tasks", timesheet: "Hours", lead_check: "Checks", week: "Week",
  person: "Person", client: "Client", assignment: "Assignment", settings: "Targets",
};
const FIELD: Record<string, string> = {
  planned: "planned", completed: "completed", reverted: "reverted", additional: "additional", hours: "hours",
  handed_in: "handed in", checked_on_time: "checked on time", locked_at: "locked",
  hours_per_week: "hrs/wk", end_week: "ends", contracted_hours: "hours", short_name: "shown as",
  hours_floor: "min hours", sort_order: "order", tech_lead_id: "tech lead", lead_id: "lead",
};
const SKIP = new Set(["id", "week_id", "person_id", "client_id", "locked_by", "source", "start_date"]);

export default function ChangeLog() {
  const { snap, week } = useApp();
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onlyWeek, setOnlyWeek] = useState(false);

  useEffect(() => {
    backend.loadAudit(400).then(setRows).catch((e) => setError(friendly(e)));
  }, [snap]);

  const weekOf = (id: string | null) => snap.weeks.find((w) => w.id === id);
  const personName = (id: unknown) => snap.people.find((p) => p.id === id)?.short_name;
  const clientCode = (id: unknown) => snap.clients.find((c) => c.id === id)?.code;
  const fmtVal = (k: string, v: unknown): string => {
    if (v == null || v === "") return "—";
    if (k === "locked_at") return "yes";
    if (k.endsWith("lead_id")) return personName(v) ?? "?";
    if (typeof v === "object") return "…";
    return String(v);
  };

  const describe = (r: AuditRow): string => {
    const a = r.after ?? {}, b = r.before;
    if (r.table_name === "settings") {
      const ar = (a.rules ?? {}) as Record<string, number>, br = ((b?.rules ?? {}) as Record<string, number>);
      const keys = Object.keys(ar).filter((k) => k !== "version" && ar[k] !== br[k]);
      return `version ${ar.version}: ` + (keys.map((k) => `${k} ${br[k] ?? "—"} → ${ar[k]}`).join(", ") || "no change");
    }
    if (r.table_name === "week" && b && "locked_at" in a && a.locked_at !== b.locked_at) return a.locked_at ? "locked the week" : "unlocked the week";
    if (r.table_name === "week" && !b) return "week started";
    if (r.table_name === "week") return "targets re-applied to the week";
    const keys = Object.keys(a).filter((k) => !SKIP.has(k) && (!b || JSON.stringify(a[k]) !== JSON.stringify(b[k])));
    if (!b && r.table_name === "assignment") return `added from ${fmtShort(String(a.start_week))}, ${fmtVal("h", a.hours_per_week)} hrs/wk`;
    return keys.map((k) => b ? `${FIELD[k] ?? k} ${fmtVal(k, b[k])} → ${fmtVal(k, a[k])}` : `${FIELD[k] ?? k} ${fmtVal(k, a[k])}`).join(", ");
  };

  const subject = (r: AuditRow): string => {
    const a = r.after ?? {};
    const parts = [personName(r.person_id ?? a.person_id), clientCode(a.client_id)];
    if (r.table_name === "client") parts.push(String(a.code));
    return parts.filter(Boolean).join(" · ");
  };

  const wk = snap.weeks.find((w) => w.start_date === week);
  const shown = (rows ?? []).filter((r) => !onlyWeek || (wk && r.week_id === wk.id));

  return (
    <div className="card">
      <h2 className="sec">Change log</h2>
      <p className="lede">
        Every change anyone makes, newest first. "Late" means it was made after that week's entries closed
        (Monday 12:00 PHT). Names come from the "You are" picker at the top, so they're only as good as what people pick.
      </p>
      <p>
        <label><input type="checkbox" checked={onlyWeek} onChange={(e) => setOnlyWeek(e.target.checked)} /> Only the selected week</label>
      </p>
      {error && <p className="banner err">{error}</p>}
      {!rows && !error && <p className="note">Loading…</p>}
      {rows && (
        <div className="scroll">
          <table className="grid left">
            <thead><tr><th>When</th><th>Who</th><th>What</th><th>For</th><th>Change</th></tr></thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={5}>No changes yet.</td></tr>}
              {shown.map((r) => {
                const w = weekOf(r.week_id);
                const late = w && r.table_name !== "week" && new Date(r.created_at) > closesAt(w.start_date);
                return (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(r.created_at)}</td>
                    <td>{r.actor ?? "—"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {WHAT[r.table_name] ?? r.table_name}{r.before ? "" : " added"}
                      {w && <div className="note">wk {fmtShort(w.start_date)}</div>}
                    </td>
                    <td>{subject(r)}</td>
                    <td className="diff">
                      {describe(r)} {late && <span className="tag yellow">late</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
