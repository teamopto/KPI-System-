export type Rules = {
  version: number;
  hoursFloor: number;        // KPI 1: minimum hours for the week
  hoursBarMax: number;       // where the hours bar reads full
  qualityGreen: number;      // KPI 2a: task completion at or above this is on track
  qualityRed: number;        // below this is off track
  checksGreen: number;       // KPI 2b: systems checked on time, on-track level
  checksRed: number;         // below this is off track
  minDivisor: number;        // min tasks = ceil(hours / minDivisor)
  capDivisor: number;        // cap tasks = max(1, round(hours / capDivisor))
};

export const DEFAULT_RULES: Rules = {
  version: 1,
  hoursFloor: 38,
  hoursBarMax: 45,
  qualityGreen: 0.85,
  qualityRed: 0.7,
  checksGreen: 1,
  checksRed: 0.9,
  minDivisor: 5,
  capDivisor: 2,
};

export type Role = "builder" | "lead" | "csm" | "owner";
export const ROLE_LABEL: Record<Role, string> = {
  builder: "Builder",
  lead: "Tech lead",
  csm: "CSM",
  owner: "Owner",
};

export type Person = {
  id: string;
  name: string;
  short_name: string;
  title: string;
  role: Role;
  lead_id: string | null;
  hours_floor: number | null;
  sort_order: number;
  active: boolean;
};

export type Client = {
  id: string;
  code: string;
  name: string;
  contracted_hours: number | null;
  tech_lead_id: string | null;
  sort_order: number;
  active: boolean;
};

export type Assignment = {
  id: string;
  person_id: string;
  client_id: string;
  hours_per_week: number | null;
  start_week: string;
  end_week: string | null;
};

export type Week = {
  id: string;
  start_date: string;
  rules: Rules;
  locked_at: string | null;
  locked_by: string | null;
};

export type Entry = {
  id: string;
  week_id: string;
  person_id: string;
  client_id: string;
  planned: number;   // tasks due this week, each recurring task once
  completed: number; // of those, approved by the lead by Friday end of shift
  reverted: number;  // times a lead sent a task back this week (shown, not scored)
  additional: number; // tasks a client added after the week started (shown, not scored)
};

export type Timesheet = {
  id: string;
  week_id: string;
  person_id: string;
  hours: number | null;
  source: "manual" | "clickup";
};

export type LeadCheck = {
  id: string;
  week_id: string;
  person_id: string;
  handed_in: number;
  checked_on_time: number;
};

export type AuditRow = {
  id: number;
  actor: string | null;
  table_name: string;
  row_id: string | null;
  week_id: string | null;
  person_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string;
};

export type Snapshot = {
  rules: Rules;
  people: Person[];
  clients: Client[];
  assignments: Assignment[];
  weeks: Week[];
  entries: Entry[];
  timesheets: Timesheet[];
  checks: LeadCheck[];
};

export type Status = "green" | "yellow" | "red" | "blank";

export const STATUS_LABEL: Record<Status, string> = {
  green: "On track",
  yellow: "Watch",
  red: "Off track",
  blank: "Not logged",
};
