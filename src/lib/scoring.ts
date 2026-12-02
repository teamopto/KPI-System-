// Scores are never stored. Everything here is computed on read from the raw
// numbers and the rules saved on that week.

import type { Assignment, Client, Entry, LeadCheck, Person, Rules, Snapshot, Status, Timesheet, Week } from "./types.ts";
import { addDays } from "./weeks.ts";

export type Counts = { planned: number; completed: number; reverted: number; additional: number };
export const NO_COUNTS: Counts = { planned: 0, completed: 0, reverted: 0, additional: 0 };

export function addCounts(t: Counts, e: { planned: number; completed: number; reverted: number; additional: number }): Counts {
  return { planned: t.planned + e.planned, completed: t.completed + e.completed, reverted: t.reverted + e.reverted, additional: t.additional + e.additional };
}

/** KPI 2a: share of the week's planned tasks the lead approved by Friday end of shift. */
export function completionOf(c: { planned: number; completed: number }): number | null {
  if (!c.planned) return null;
  return c.completed / c.planned;
}

export function checksOf(handedIn: number | null | undefined, checked: number | null | undefined): number | null {
  if (!handedIn) return null;
  return (checked ?? 0) / handedIn;
}

export function statusOf(hours: number | null | undefined, quality: number | null, checks: number | null, floor: number, r: Rules): Status {
  if (hours == null) return "blank";
  if (hours < floor) return "red";
  if ((quality != null && quality < r.qualityRed) || (checks != null && checks < r.checksRed)) return "red";
  if ((quality != null && quality < r.qualityGreen) || (checks != null && checks < r.checksGreen)) return "yellow";
  return "green";
}

/** Colour level for a completion score on its own (a client, or a cell in History). People's
 *  overall status also checks hours and lead checks: see statusOf. */
export function levelOf(completion: number | null, r: Rules): Status {
  if (completion == null) return "blank";
  return completion >= r.qualityGreen ? "green" : completion >= r.qualityRed ? "yellow" : "red";
}

/** Guidance on planned tasks per client, never scored. Null when the assignment has no set hours. */
export function minCap(hours: number | null | undefined, r: Rules): { min: number; cap: number } | null {
  if (!hours) return null;
  return { min: Math.ceil(hours / r.minDivisor), cap: Math.max(1, Math.round(hours / r.capDivisor)) };
}

export function floorFor(p: Person, r: Rules): number {
  return p.hours_floor ?? r.hoursFloor;
}

export const pct = (v: number | null | undefined) => (v == null ? "—" : Math.round(v * 100) + "%");

// ------------------------------------------------------------ snapshot views

export function weekRow(s: Snapshot, w: string): Week | undefined {
  return s.weeks.find((x) => x.start_date === w);
}

export function rulesFor(s: Snapshot, w: string): Rules {
  return weekRow(s, w)?.rules ?? s.rules;
}

export function assignedIn(a: Assignment, w: string): boolean {
  return a.start_week <= w && (a.end_week == null || a.end_week > w);
}

export type Line = {
  client: Client;
  assignment?: Assignment;
  entry?: Entry;
  hint: { min: number; cap: number } | null;
  completion: number | null; // this client's own completed / planned
  level: Status;             // colour for that score alone
};

export type PersonWeek = {
  person: Person;
  rules: Rules;
  floor: number;
  lines: Line[];
  timesheet?: Timesheet;
  check?: LeadCheck;
  hours: number | null;
  counts: Counts;
  quality: number | null; // task completion (KPI 2a)
  checks: number | null;
  shown: number | null; // the single % shown on the roster: the weaker of completion and checks
  status: Status;
};

export function personWeek(s: Snapshot, p: Person, w: string): PersonWeek {
  const rules = rulesFor(s, w);
  const wk = weekRow(s, w);
  const entries = wk ? s.entries.filter((e) => e.week_id === wk.id && e.person_id === p.id) : [];
  const assigned = s.assignments.filter((a) => a.person_id === p.id && assignedIn(a, w));

  const lines: Line[] = [];
  const seen = new Set<string>();
  for (const a of assigned) {
    const client = s.clients.find((c) => c.id === a.client_id);
    if (!client || seen.has(client.id)) continue;
    const entry = entries.find((e) => e.client_id === client.id);
    if (!client.active && !entry) continue;
    seen.add(client.id);
    const completion = entry ? completionOf(entry) : null;
    lines.push({ client, assignment: a, entry, hint: minCap(a.hours_per_week, rules), completion, level: levelOf(completion, rules) });
  }
  // Work logged against a client that is no longer assigned still counts.
  for (const e of entries) {
    if (seen.has(e.client_id)) continue;
    const client = s.clients.find((c) => c.id === e.client_id);
    if (!client) continue;
    seen.add(client.id);
    const completion = completionOf(e);
    lines.push({ client, entry: e, hint: null, completion, level: levelOf(completion, rules) });
  }
  lines.sort((a, b) => a.client.sort_order - b.client.sort_order || a.client.code.localeCompare(b.client.code));

  // Overall = all tasks combined, so a client with more tasks weighs more.
  const counts = entries.reduce<Counts>(addCounts, NO_COUNTS);
  const timesheet = wk ? s.timesheets.find((t) => t.week_id === wk.id && t.person_id === p.id) : undefined;
  const check = wk ? s.checks.find((c) => c.week_id === wk.id && c.person_id === p.id) : undefined;
  const hours = timesheet?.hours ?? null;
  const quality = completionOf(counts);
  const checks = checksOf(check?.handed_in, check?.checked_on_time);
  const floor = floorFor(p, rules);
  const shown = checks != null ? Math.min(quality ?? 1, checks) : quality;
  return {
    person: p, rules, floor, lines, timesheet, check, hours, counts, quality, checks, shown,
    status: statusOf(hours, quality, checks, floor, rules),
  };
}

/** People on the roster for a week: active non-owners, plus anyone with data that week. */
export function rosterFor(s: Snapshot, w: string): Person[] {
  const wk = weekRow(s, w);
  const hasData = (id: string) =>
    !!wk && (s.entries.some((e) => e.week_id === wk.id && e.person_id === id) ||
      s.timesheets.some((t) => t.week_id === wk.id && t.person_id === id) ||
      s.checks.some((c) => c.week_id === wk.id && c.person_id === id));
  return s.people
    .filter((p) => (p.active && p.role !== "owner") || hasData(p.id))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

/** Two Red weeks in a row raise an escalation flag for IDS. */
export function isEscalated(s: Snapshot, p: Person, w: string): boolean {
  return personWeek(s, p, w).status === "red" && personWeek(s, p, addDays(w, -7)).status === "red";
}

export type ClientWeek = { client: Client; who: string[]; counts: Counts; quality: number | null; status: Status };

export function clientWeek(s: Snapshot, w: string): ClientWeek[] {
  const wk = weekRow(s, w);
  const rules = rulesFor(s, w);
  if (!wk) return [];
  const map = new Map<string, ClientWeek>();
  for (const e of s.entries.filter((x) => x.week_id === wk.id)) {
    const client = s.clients.find((c) => c.id === e.client_id);
    if (!client) continue;
    const row = map.get(client.id) ?? { client, who: [], counts: NO_COUNTS, quality: null, status: "blank" as Status };
    row.counts = addCounts(row.counts, e);
    const person = s.people.find((p) => p.id === e.person_id);
    if (person && e.planned && !row.who.includes(person.short_name)) row.who.push(person.short_name);
    map.set(client.id, row);
  }
  return [...map.values()]
    .map((r) => {
      const q = completionOf(r.counts);
      return { ...r, quality: q, status: levelOf(q, rules) };
    })
    .sort((a, b) => a.client.sort_order - b.client.sort_order || a.client.code.localeCompare(b.client.code));
}
