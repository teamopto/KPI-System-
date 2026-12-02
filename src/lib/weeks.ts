// All week maths uses ISO date strings (YYYY-MM-DD) and Philippine time, so the
// app behaves the same wherever the person opening it happens to be.

const TZ = "Asia/Manila";

export function todayPHT(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function mondayOf(iso: string): string {
  const day = new Date(iso + "T00:00:00Z").getUTCDay(); // 0 = Sunday
  return addDays(iso, -((day + 6) % 7));
}

export function currentWeek(now = new Date()): string {
  return mondayOf(todayPHT(now));
}

/** Entries close at 12:00 PHT on the Monday after the week ends. */
export function closesAt(weekStart: string): Date {
  return new Date(addDays(weekStart, 7) + "T12:00:00+08:00");
}

export function isLate(weekStart: string, at = new Date()): boolean {
  return at.getTime() > closesAt(weekStart).getTime();
}

export function fmtShort(iso: string): string {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function fmtWeek(iso: string): string {
  return "Week of " + fmtShort(iso);
}

export function fmtDateTime(ts: string): string {
  return new Date(ts).toLocaleString("en-GB", {
    timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }) + " PHT";
}

/** Every Monday from `from` to `to`, inclusive. */
export function mondaysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let w = mondayOf(from); w <= to; w = addDays(w, 7)) out.push(w);
  return out;
}
