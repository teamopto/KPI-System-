import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AuditRow, Rules, Snapshot, Week } from "./types.ts";
import { DEFAULT_RULES } from "./types.ts";
import { demoSeed } from "./demoSeed.ts";

type Row = Record<string, unknown>;
type Id = string | number;

export interface Backend {
  mode: "live" | "demo";
  loadAll(): Promise<Snapshot>;
  loadAudit(limit: number): Promise<AuditRow[]>;
  insert(table: string, row: Row): Promise<void>;
  update(table: string, id: Id, patch: Row): Promise<void>;
  upsert(table: string, row: Row, conflict: string[]): Promise<void>;
  ensureWeek(start: string, rules: Rules, actor: string): Promise<Week>;
}

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

function normalize(s: Snapshot): Snapshot {
  return {
    ...s,
    rules: { ...DEFAULT_RULES, ...s.rules },
    weeks: s.weeks.map((w) => ({ ...w, rules: { ...DEFAULT_RULES, ...w.rules } })),
    people: s.people.map((p) => ({ ...p, hours_floor: num(p.hours_floor) })),
    clients: s.clients.map((c) => ({ ...c, contracted_hours: num(c.contracted_hours) })),
    assignments: s.assignments.map((a) => ({ ...a, hours_per_week: num(a.hours_per_week) })),
    timesheets: s.timesheets.map((t) => ({ ...t, hours: num(t.hours) })),
  };
}

/** Turns database errors into something a person can act on. */
export function friendly(err: unknown): string {
  const msg = err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err);
  if (/locked/i.test(msg)) return msg;
  if (/check constraint/i.test(msg)) {
    if (/hours/i.test(msg)) return "Hours must be between 0 and 80.";
    if (/lead_check/i.test(msg)) return "Checked on time can't be more than the tasks handed in.";
    if (/entry/i.test(msg)) return "Completed can't be more than planned.";
    return "One of the numbers is outside what's allowed.";
  }
  if (/duplicate key/i.test(msg) && /code/i.test(msg)) return "Another client already uses that code.";
  if (/Failed to fetch|NetworkError/i.test(msg)) return "Couldn't reach the database. Check your connection and try again.";
  return msg;
}

// ------------------------------------------------------------------ live

class SupabaseBackend implements Backend {
  mode = "live" as const;
  private client: SupabaseClient | null = null;
  constructor(private url: string, private key: string) {}

  // Created on first use, so the page can finish loading the library first.
  private get sb(): SupabaseClient {
    this.client ??= createClient(this.url, this.key, { auth: { persistSession: false } });
    return this.client;
  }

  private async all<T>(table: string, order = "id"): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.sb.from(table).select("*").order(order).range(from, from + 999);
      if (error) throw error;
      out.push(...(data as T[]));
      if (data.length < 1000) return out;
    }
  }

  async loadAll(): Promise<Snapshot> {
    const [settings, people, clients, assignments, weeks, entries, timesheets, checks] = await Promise.all([
      this.all<{ rules: Rules }>("settings"),
      this.all("person"), this.all("client"), this.all("assignment"), this.all("week", "start_date"),
      this.all("entry"), this.all("timesheet"), this.all("lead_check"),
    ]);
    return normalize({
      rules: settings[0]?.rules ?? DEFAULT_RULES,
      people, clients, assignments, weeks, entries, timesheets, checks,
    } as Snapshot);
  }

  async loadAudit(limit: number): Promise<AuditRow[]> {
    const { data, error } = await this.sb.from("audit").select("*").order("id", { ascending: false }).limit(limit);
    if (error) throw error;
    return data as AuditRow[];
  }

  async insert(table: string, row: Row) {
    const { error } = await this.sb.from(table).insert(row);
    if (error) throw error;
  }

  async update(table: string, id: Id, patch: Row) {
    const { error } = await this.sb.from(table).update(patch).eq("id", id);
    if (error) throw error;
  }

  async upsert(table: string, row: Row, conflict: string[]) {
    const { error } = await this.sb.from(table).upsert(row, { onConflict: conflict.join(",") });
    if (error) throw error;
  }

  async ensureWeek(start: string, rules: Rules, actor: string): Promise<Week> {
    const found = await this.sb.from("week").select("*").eq("start_date", start).maybeSingle();
    if (found.error) throw found.error;
    if (found.data) return found.data as Week;
    const { error } = await this.sb
      .from("week")
      .upsert({ start_date: start, rules, updated_by: actor }, { onConflict: "start_date", ignoreDuplicates: true });
    if (error) throw error;
    const again = await this.sb.from("week").select("*").eq("start_date", start).single();
    if (again.error) throw again.error;
    return again.data as Week;
  }
}

// ------------------------------------------------------------------ demo

const DEMO_KEY = "optogrow-kpi-demo-v3";
type DemoTables = Omit<Snapshot, "rules"> & { settings: { rules: Rules }; audit: AuditRow[] };

class DemoBackend implements Backend {
  mode = "demo" as const;
  private t: DemoTables;

  constructor() {
    let saved: DemoTables | null = null;
    try {
      const raw = localStorage.getItem(DEMO_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch { /* storage unavailable: start fresh */ }
    this.t = saved ?? { ...demoSeed(), settings: { rules: DEFAULT_RULES }, audit: [] };
  }

  private persist() {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(this.t)); } catch { /* ignore */ }
  }

  private list(table: string): Row[] {
    const map: Record<string, keyof DemoTables> = {
      person: "people", client: "clients", assignment: "assignments", week: "weeks",
      entry: "entries", timesheet: "timesheets", lead_check: "checks",
    };
    return this.t[map[table]] as unknown as Row[];
  }

  private guard(table: string, row: Row) {
    if (["entry", "timesheet", "lead_check"].includes(table)) {
      const wk = this.t.weeks.find((w) => w.id === row.week_id);
      if (wk?.locked_at) throw new Error("This week is locked. Unlock it in the app before editing.");
    }
    if (table === "entry") {
      const p = Number(row.planned), c = Number(row.completed), r = Number(row.reverted), a = Number(row.additional ?? 0);
      if (p < 0 || c < 0 || r < 0 || a < 0 || c > p) throw new Error("violates check constraint on entry");
    }
    if (table === "lead_check" && Number(row.checked_on_time) > Number(row.handed_in)) throw new Error("violates check constraint on lead_check");
    if (table === "timesheet" && row.hours != null && (Number(row.hours) < 0 || Number(row.hours) > 80)) throw new Error("violates check constraint hours");
  }

  private log(table: string, before: Row | null, after: Row) {
    const strip = (r: Row | null) => {
      if (!r) return null;
      const { updated_by: _a, updated_at: _b, ...rest } = r;
      return rest;
    };
    if (before && JSON.stringify(strip(before)) === JSON.stringify(strip(after))) return;
    this.t.audit.unshift({
      id: (this.t.audit[0]?.id ?? 0) + 1,
      actor: (after.updated_by as string) ?? null,
      table_name: table,
      row_id: String(after.id),
      week_id: (after.week_id as string) ?? (table === "week" ? (after.id as string) : null),
      person_id: (after.person_id as string) ?? (table === "person" ? (after.id as string) : null),
      before: strip(before),
      after: strip(after),
      created_at: new Date().toISOString(),
    });
  }

  async loadAll(): Promise<Snapshot> {
    const { settings, audit: _audit, ...rest } = structuredClone(this.t);
    return normalize({ ...rest, rules: settings.rules });
  }

  async loadAudit(limit: number) {
    return this.t.audit.slice(0, limit);
  }

  async insert(table: string, row: Row) {
    this.guard(table, row);
    const full = { id: crypto.randomUUID(), ...row };
    this.list(table).push(full);
    this.log(table, null, full);
    this.persist();
  }

  async update(table: string, id: Id, patch: Row) {
    if (table === "settings") {
      const before = { id: 1, ...this.t.settings } as Row;
      this.t.settings = { ...this.t.settings, ...(patch as { rules: Rules }) };
      this.log("settings", before, { id: 1, ...this.t.settings, updated_by: patch.updated_by });
      this.persist();
      return;
    }
    const rows = this.list(table);
    const i = rows.findIndex((r) => r.id === id);
    if (i < 0) throw new Error("Row not found");
    const next = { ...rows[i], ...patch };
    if (table === "week" && rows[i].locked_at && next.locked_at && JSON.stringify(rows[i].rules) !== JSON.stringify(next.rules)) {
      throw new Error("This week is locked, so its targets cannot change.");
    }
    this.guard(table, next);
    const before = rows[i];
    rows[i] = next;
    this.log(table, before, next);
    this.persist();
  }

  async upsert(table: string, row: Row, conflict: string[]) {
    const rows = this.list(table);
    const existing = rows.find((r) => conflict.every((k) => r[k] === row[k]));
    if (existing) return this.update(table, existing.id as string, row);
    return this.insert(table, row);
  }

  async ensureWeek(start: string, rules: Rules, actor: string): Promise<Week> {
    let wk = this.t.weeks.find((w) => w.start_date === start);
    if (!wk) {
      await this.insert("week", { start_date: start, rules, locked_at: null, locked_by: null, updated_by: actor });
      wk = this.t.weeks.find((w) => w.start_date === start)!;
    }
    return wk;
  }

  reset() {
    try { localStorage.removeItem(DEMO_KEY); } catch { /* ignore */ }
  }
}

// ------------------------------------------------------------------ pick one

// Settings come from the page's KPI_CONFIG block (single-file build) or from the
// build's environment variables (Netlify). Unfilled placeholders count as unset.
type KpiConfig = { supabaseUrl?: string; supabaseKey?: string };
const pageConfig = (globalThis as { KPI_CONFIG?: KpiConfig }).KPI_CONFIG ?? {};
const filled = (v: string | undefined) => (v && !v.startsWith("PASTE_") ? v.trim() : undefined);
const url = filled(pageConfig.supabaseUrl) ?? filled(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const key = filled(pageConfig.supabaseKey) ?? filled(import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined);

export const backend: Backend = url && key
  ? new SupabaseBackend(url, key)
  : new DemoBackend();

export function resetDemo() {
  if (backend instanceof DemoBackend) backend.reset();
}
