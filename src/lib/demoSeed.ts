// Sample data for demo mode only (no Supabase keys set). The live database is
// seeded from supabase/schema.sql and starts with no KPI numbers.

import type { Assignment, Client, Entry, LeadCheck, Person, Role, Snapshot, Timesheet, Week } from "./types.ts";
import { DEFAULT_RULES } from "./types.ts";

export function demoSeed(): Omit<Snapshot, "rules"> {
  const people: Person[] = ([
    ["kevin", "Kevin Rei Odi", "Kevin", "CSM / Tech", "csm"],
    ["jassel", "Jassel Guillen", "Jassel", "Builder", "builder"],
    ["franz", "Franz Enriquez", "Franz", "Builder", "builder"],
    ["renzo", "Renzo Aguinaldo", "Renzo", "CSM / Tech", "csm"],
    ["peter", "Peter Allen Soriano", "Peter", "Builder", "builder"],
    ["nath", "Nathaniel Uy", "Nathaniel", "Builder", "builder"],
    ["diego", "Diego Navarro", "Diego", "Tech lead", "lead"],
    ["frangel", "Frangel Florendo", "Frangel", "Tech lead", "lead"],
    ["nico", "John Nicolas Oandasan", "Nico", "CSM · finance", "csm"],
    ["cody", "Cody Lardizabal", "Cody", "Owner", "owner"],
  ] as [string, string, string, string, Role][]).map(([id, name, short_name, title, role], i) => ({
    id, name, short_name, title, role, lead_id: null, hours_floor: null, sort_order: (i + 1) * 10, active: true,
  }));

  const clients: Client[] = ([
    ["7FA", 40, "diego"], ["GOA", 20, "diego"], ["PHM", 20, "diego"], ["LSS", 35, "diego"],
    ["EWM", 10, "frangel"], ["PWM", null, "frangel"], ["Internal", null, "frangel"],
  ] as [string, number | null, string][]).map(([code, hours, lead], i) => ({
    id: "c-" + code, code, name: code, contracted_hours: hours, tech_lead_id: lead, sort_order: (i + 1) * 10, active: true,
  }));

  const assignments: Assignment[] = ([
    ["kevin", "LSS", 15], ["kevin", "EWM", 5],
    ["jassel", "LSS", 5], ["jassel", "GOA", 10], ["jassel", "PWM", null],
    ["franz", "PHM", 10], ["franz", "EWM", 5],
    ["renzo", "GOA", 10], ["renzo", "PHM", 10],
    ["peter", "LSS", 15], ["nath", "7FA", 20], ["diego", "7FA", 20], ["frangel", "Internal", null],
  ] as [string, string, number | null][]).map(([p, c, h], i) => ({
    id: "a-" + i, person_id: p, client_id: "c-" + c, hours_per_week: h, start_week: "2026-11-02", end_week: null,
  }));

  type WeekData = Record<string, { hours: number; check?: [number, number] } & Record<string, unknown>>;
  // Per client: [planned, completed, reverted, additional]
  const sample: Record<string, WeekData> = {
    "2026-11-16": {
      kevin: { LSS: [5, 5, 1], EWM: [2, 1, 1, 1], hours: 39 }, jassel: { LSS: [3, 3, 0], GOA: [3, 3, 1], hours: 38.5 },
      franz: { PHM: [4, 4, 0], EWM: [1, 1, 0], hours: 38 }, renzo: { GOA: [3, 3, 1], PHM: [4, 3, 0], hours: 40 },
      peter: { LSS: [4, 4, 1], hours: 36 }, nath: { "7FA": [6, 6, 0], hours: 41 },
      diego: { "7FA": [5, 5, 1], hours: 36, check: [30, 28] }, frangel: { Internal: [2, 2, 0], hours: 39, check: [12, 12] },
      nico: { hours: 38.5 },
    },
    "2026-11-23": {
      kevin: { LSS: [6, 6, 0], EWM: [2, 2, 0], hours: 40 }, jassel: { LSS: [2, 2, 0], GOA: [3, 3, 0], hours: 39 },
      franz: { PHM: [4, 3, 2, 2], EWM: [2, 2, 0, 1], hours: 38.5 }, renzo: { GOA: [4, 4, 0], PHM: [3, 3, 1], hours: 39 },
      peter: { LSS: [5, 5, 0], hours: 37 }, nath: { "7FA": [6, 5, 1, 1], hours: 40 },
      diego: { "7FA": [6, 6, 0], hours: 39, check: [32, 32] }, frangel: { Internal: [1, 1, 0], hours: 38, check: [10, 9] },
      nico: { hours: 39 },
    },
  };

  const weeks: Week[] = [];
  const entries: Entry[] = [];
  const timesheets: Timesheet[] = [];
  const checks: LeadCheck[] = [];
  let n = 0;
  for (const [start, data] of Object.entries(sample)) {
    const week_id = "w-" + start;
    weeks.push({ id: week_id, start_date: start, rules: DEFAULT_RULES, locked_at: null, locked_by: null });
    for (const [person_id, d] of Object.entries(data)) {
      timesheets.push({ id: "t-" + n++, week_id, person_id, hours: d.hours, source: "manual" });
      if (d.check) checks.push({ id: "k-" + n++, week_id, person_id, handed_in: d.check[0], checked_on_time: d.check[1] });
      for (const [code, v] of Object.entries(d)) {
        if (!Array.isArray(v) || code === "check") continue;
        const [planned, completed, reverted, additional = 0] = v as number[];
        entries.push({ id: "e-" + n++, week_id, person_id, client_id: "c-" + code, planned, completed, reverted, additional });
      }
    }
  }
  return { people, clients, assignments, weeks, entries, timesheets, checks };
}
