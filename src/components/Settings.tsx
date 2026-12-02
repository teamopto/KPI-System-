import { useState } from "react";
import { useApp } from "../lib/app.tsx";
import { backend } from "../lib/backend.ts";
import { assignedIn, minCap, weekRow } from "../lib/scoring.ts";
import { DEFAULT_RULES, ROLE_LABEL, type Assignment, type Rules } from "../lib/types.ts";
import { currentWeek, fmtShort } from "../lib/weeks.ts";
import EditTable from "./EditTable.tsx";
import ChangeLog from "./ChangeLog.tsx";

const SECTIONS = [
  ["targets", "KPI targets"],
  ["assignments", "Assignments"],
  ["people", "People"],
  ["clients", "Clients"],
  ["log", "Change log"],
] as const;
type Section = (typeof SECTIONS)[number][0];

export default function Settings() {
  const [section, setSection] = useState<Section>("targets");
  return (
    <section>
      <div className="subnav" role="group" aria-label="Settings sections">
        {SECTIONS.map(([k, label]) => (
          <button key={k} aria-pressed={section === k} onClick={() => setSection(k)}>{label}</button>
        ))}
      </div>
      {section === "targets" && <Targets />}
      {section === "assignments" && <Assignments />}
      {section === "people" && <People />}
      {section === "clients" && <Clients />}
      {section === "log" && <ChangeLog />}
    </section>
  );
}

// ------------------------------------------------------------------ targets

type RuleField = { key: keyof Rules; label: string; hint: string; percent?: boolean; step?: string };
const RULE_FIELDS: RuleField[] = [
  { key: "hoursFloor", label: "Minimum hours per week", hint: "KPI 1. Under this makes the week Red. Can be overridden per person.", step: "0.5" },
  { key: "qualityGreen", label: "Tasks completed: on track at", hint: "KPI 2a: completed ÷ planned. At or above this is green.", percent: true },
  { key: "qualityRed", label: "Tasks completed: off track below", hint: "Below this is Red. In between is Watch.", percent: true },
  { key: "checksGreen", label: "Tasks checked on time: on track at", hint: "KPI 2b for tech leads.", percent: true },
  { key: "checksRed", label: "Tasks checked on time: off track below", hint: "Below this is Red.", percent: true },
  { key: "minDivisor", label: "Min planned tasks = hours ÷", hint: "Guidance only. Rounded up.", step: "0.5" },
  { key: "capDivisor", label: "Cap planned tasks = hours ÷", hint: "Guidance only. Rounded, at least 1.", step: "0.5" },
  { key: "hoursBarMax", label: "Hours bar reads full at", hint: "Display only.", step: "1" },
];

function Targets() {
  const { snap, week, actor, run } = useApp();
  const toForm = (r: Rules) =>
    Object.fromEntries(RULE_FIELDS.map((f) => [f.key, String(f.percent ? Math.round(r[f.key] * 1000) / 10 : r[f.key])]));
  const [form, setForm] = useState<Record<string, string>>(toForm(snap.rules));
  const wk = weekRow(snap, week);
  const locked = !!wk?.locked_at;
  const [applyToWeek, setApplyToWeek] = useState(!locked);

  const parsed = Object.fromEntries(RULE_FIELDS.map((f) => {
    const n = Number(form[f.key]);
    return [f.key, f.percent ? n / 100 : n];
  })) as Partial<Rules>;
  const invalid = RULE_FIELDS.some((f) => form[f.key].trim() === "" || isNaN(Number(form[f.key])) || Number(form[f.key]) < 0)
    || parsed.qualityRed! > parsed.qualityGreen! || parsed.checksRed! > parsed.checksGreen!
    || parsed.minDivisor === 0 || parsed.capDivisor === 0 || parsed.hoursBarMax === 0;

  const save = () => {
    const rules: Rules = { ...snap.rules, ...parsed, version: snap.rules.version + 1 };
    run(async () => {
      await backend.update("settings", 1, { rules, updated_by: actor });
      if (applyToWeek && !locked) {
        const w = await backend.ensureWeek(week, rules, actor);
        await backend.update("week", w.id, { rules, updated_by: actor });
      }
    }, "Targets saved");
  };

  const weekRules = wk?.rules;
  const weekDiffers = weekRules && JSON.stringify({ ...weekRules, version: 0 }) !== JSON.stringify({ ...snap.rules, version: 0 });

  return (
    <div className="card">
      <h2 className="sec">KPI targets</h2>
      <p className="lede">
        New targets apply to weeks from now on. Past weeks keep the targets they were scored under, so changing
        a number here never rewrites history. Currently on version {snap.rules.version}.
      </p>
      {weekDiffers && (
        <p className="banner lock" style={{ marginBottom: 14 }}>
          The {"week of " + fmtShort(week)} is scored with version {weekRules!.version}, which differs from the current targets.
        </p>
      )}
      <div className="rules">
        {RULE_FIELDS.map((f) => (
          <label key={f.key}>
            {f.label}
            <span className="in">
              <input
                className="field n" type="number" min={0} step={f.step ?? "1"} value={form[f.key]}
                onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
              />
              {f.percent ? "%" : f.key === "hoursFloor" || f.key === "hoursBarMax" ? "hours" : ""}
            </span>
            <small>{f.hint}</small>
          </label>
        ))}
      </div>
      <p style={{ marginTop: 18 }}>
        <label>
          <input type="checkbox" checked={applyToWeek && !locked} disabled={locked} onChange={(e) => setApplyToWeek(e.target.checked)} />{" "}
          Also re-score the {"week of " + fmtShort(week)} with these targets{locked ? " (locked)" : ""}
        </label>
      </p>
      {invalid && <p className="note" style={{ color: "var(--bad)" }}>Check the numbers: off-track levels must be below on-track levels, and nothing can be blank or zero where it divides.</p>}
      <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button className="btn" disabled={invalid} onClick={save}>Save targets</button>
        <button className="btn line" onClick={() => setForm(toForm(snap.rules))}>Undo changes</button>
        <button className="btn line" onClick={() => setForm(toForm(DEFAULT_RULES))}>Fill in the spec defaults</button>
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ people

function People() {
  const { snap } = useApp();
  const leads = snap.people.filter((p) => p.active && (p.role === "lead" || p.role === "csm" || p.role === "owner"));
  return (
    <div className="card">
      <h2 className="sec">People</h2>
      <p className="lede">
        Everyone who logs a week. Tech leads also log tasks checked on time. Owners don't appear on the roster.
        To remove someone, untick Active: their history stays.
        Leave "Min hours" blank to use the team minimum ({snap.rules.hoursFloor}).
      </p>
      <EditTable
        table="person" noun="Person" addLabel="Add a person"
        rows={[...snap.people].sort((a, b) => a.sort_order - b.sort_order)}
        blank={{ name: "", short_name: "", title: "", role: "builder", lead_id: null, hours_floor: null, sort_order: 100, active: true }}
        cols={[
          { key: "name", label: "Full name", type: "text", required: true },
          { key: "short_name", label: "Shown as", type: "text", required: true },
          { key: "title", label: "Title", type: "text", placeholder: "e.g. Builder" },
          { key: "role", label: "Role", type: "select", required: true, options: Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label })) },
          { key: "lead_id", label: "Lead", type: "select", hint: "Who gets escalations for this person", options: leads.map((p) => ({ value: p.id, label: p.short_name })) },
          { key: "hours_floor", label: "Min hours", type: "number", placeholder: String(snap.rules.hoursFloor) },
          { key: "sort_order", label: "Order", type: "number", hint: "Lower numbers show first" },
          { key: "active", label: "Active", type: "check" },
        ]}
      />
    </div>
  );
}

// ------------------------------------------------------------------ clients

function Clients() {
  const { snap } = useApp();
  const leads = snap.people.filter((p) => p.active && p.role !== "owner");
  return (
    <div className="card">
      <h2 className="sec">Clients</h2>
      <p className="lede">
        To stop tracking a client, untick Active. Past weeks keep their numbers. Contracted hours are for reference;
        the min/cap hints come from each person's assigned hours.
      </p>
      <EditTable
        table="client" noun="Client" addLabel="Add a client"
        rows={[...snap.clients].sort((a, b) => a.sort_order - b.sort_order)}
        blank={{ code: "", name: "", contracted_hours: null, tech_lead_id: null, sort_order: 100, active: true }}
        cols={[
          { key: "code", label: "Code", type: "text", required: true, placeholder: "e.g. 7FA" },
          { key: "name", label: "Name", type: "text" },
          { key: "contracted_hours", label: "Hours / week", type: "number", placeholder: "—" },
          { key: "tech_lead_id", label: "Tech lead", type: "select", options: leads.map((p) => ({ value: p.id, label: p.short_name })) },
          { key: "sort_order", label: "Order", type: "number" },
          { key: "active", label: "Active", type: "check" },
        ]}
      />
    </div>
  );
}

// ------------------------------------------------------------------ assignments

function Assignments() {
  const { snap, actor, run } = useApp();
  const cw = currentWeek();
  const [hoursDraft, setHoursDraft] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState<Record<string, { client: string; hours: string }>>({});

  const people = snap.people.filter((p) => p.active && p.role !== "owner").sort((a, b) => a.sort_order - b.sort_order);
  const clientOf = (id: string) => snap.clients.find((c) => c.id === id);

  const end = (a: Assignment) => backend.update("assignment", a.id, { end_week: a.start_week < cw ? cw : a.start_week, updated_by: actor });

  const changeHours = (a: Assignment, raw: string) => {
    const hours = raw.trim() === "" ? null : Number(raw);
    run(async () => {
      if (a.start_week < cw) {
        await end(a);
        await backend.insert("assignment", { person_id: a.person_id, client_id: a.client_id, hours_per_week: hours, start_week: cw, end_week: null, updated_by: actor });
      } else {
        await backend.update("assignment", a.id, { hours_per_week: hours, updated_by: actor });
      }
    }, "Assignment updated").then((ok) => ok && setHoursDraft(({ [a.id]: _, ...rest }) => rest));
  };

  const remove = (a: Assignment) => {
    const c = clientOf(a.client_id);
    if (!confirm(`Take ${c?.code} off this person from the ${"week of " + fmtShort(cw)}? Past weeks are not affected.`)) return;
    run(() => end(a), "Assignment ended");
  };

  const add = (personId: string) => {
    const d = adding[personId];
    if (!d?.client) return;
    run(() => backend.insert("assignment", {
      person_id: personId, client_id: d.client, hours_per_week: d.hours.trim() === "" ? null : Number(d.hours),
      start_week: cw, end_week: null, updated_by: actor,
    }), "Assignment added").then((ok) => ok && setAdding(({ [personId]: _, ...rest }) => rest));
  };

  return (
    <div className="card">
      <h2 className="sec">Who works on which client</h2>
      <p className="lede">
        Changes take effect from the {"week of " + fmtShort(cw)} (this week). Earlier weeks keep the assignments they
        were scored under. Hours per week set the task guidance: min = hours ÷ {snap.rules.minDivisor} rounded up,
        cap = hours ÷ {snap.rules.capDivisor}. Leave hours blank for "as needed".
      </p>
      {people.map((p) => {
        const mine = snap.assignments
          .filter((a) => a.person_id === p.id && assignedIn(a, cw))
          .sort((a, b) => (clientOf(a.client_id)?.sort_order ?? 0) - (clientOf(b.client_id)?.sort_order ?? 0));
        const free = snap.clients.filter((c) => c.active && !mine.some((a) => a.client_id === c.id));
        const d = adding[p.id] ?? { client: "", hours: "" };
        return (
          <div key={p.id} className="assign-person">
            <div>
              <strong>{p.short_name}</strong>
              <div className="note">{p.title || ROLE_LABEL[p.role]}</div>
            </div>
            <div className="assign-list">
              {mine.length === 0 && <span className="note">No clients. Timesheet only.</span>}
              {mine.map((a) => {
                const c = clientOf(a.client_id);
                const draft = hoursDraft[a.id];
                const value = draft ?? (a.hours_per_week == null ? "" : String(a.hours_per_week));
                const hint = minCap(value.trim() === "" ? null : Number(value), snap.rules);
                return (
                  <div key={a.id} className="assign-line">
                    <span className="code">{c?.code ?? "?"}</span>
                    <input
                      className="field n" type="number" min={0} step="0.5" placeholder="as needed" value={value}
                      aria-label={`${p.short_name} hours per week on ${c?.code}`}
                      onChange={(e) => setHoursDraft((s) => ({ ...s, [a.id]: e.target.value }))}
                    />
                    <span className="note">hrs/wk · {hint ? `aim for ${hint.min}–${hint.cap} tasks` : "as needed"}</span>
                    {draft != null && <button className="btn sm" onClick={() => changeHours(a, draft)}>Save</button>}
                    <button className="btn sm danger" onClick={() => remove(a)}>Remove</button>
                  </div>
                );
              })}
              {free.length > 0 && (
                <div className="assign-line">
                  <select
                    className="field" style={{ width: "auto" }} value={d.client} aria-label={`Add a client for ${p.short_name}`}
                    onChange={(e) => setAdding((s) => ({ ...s, [p.id]: { ...d, client: e.target.value } }))}
                  >
                    <option value="">+ add a client…</option>
                    {free.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
                  </select>
                  {d.client && (
                    <>
                      <input
                        className="field n" type="number" min={0} step="0.5" placeholder="hrs/wk" value={d.hours}
                        aria-label="Hours per week"
                        onChange={(e) => setAdding((s) => ({ ...s, [p.id]: { ...d, hours: e.target.value } }))}
                      />
                      <button className="btn sm" onClick={() => add(p.id)}>Add</button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
