// Run with: npm test
import assert from "node:assert/strict";
import { addCounts, checksOf, completionOf, levelOf, minCap, NO_COUNTS, statusOf } from "./scoring.ts";
import { DEFAULT_RULES as R } from "./types.ts";
import { closesAt, currentWeek, mondayOf } from "./weeks.ts";

// KPI 2a: completed / planned. Reverts are shown but never change the score.
assert.equal(completionOf({ planned: 0, completed: 0, reverted: 0 }), null);
assert.equal(completionOf({ planned: 6, completed: 6, reverted: 0 }), 1);
assert.equal(completionOf({ planned: 6, completed: 6, reverted: 5 }), 1);
assert.equal(completionOf({ planned: 6, completed: 5, reverted: 1 })!.toFixed(3), "0.833");
assert.equal(completionOf({ planned: 8, completed: 7, reverted: 0 }), 0.875);

// Overall = all tasks combined; per-client scores stand on their own
const phm = { planned: 6, completed: 5, reverted: 3, additional: 2 }, ewm = { planned: 2, completed: 2, reverted: 0, additional: 0 };
const all = [phm, ewm].reduce(addCounts, NO_COUNTS);
assert.deepEqual(all, { planned: 8, completed: 7, reverted: 3, additional: 2 });
assert.equal(completionOf(all), 0.875);                       // 88%, not the 92% average of 83% and 100%
assert.equal(levelOf(completionOf(phm), R), "yellow");         // PHM 83% on its own
assert.equal(levelOf(completionOf(ewm), R), "green");
assert.equal(levelOf(null, R), "blank");

// KPI 2b
assert.equal(checksOf(0, 0), null);
assert.equal(checksOf(30, 28)!.toFixed(3), "0.933");

// Status ladder
assert.equal(statusOf(null, 1, null, 38, R), "blank");
assert.equal(statusOf(37.5, 1, 1, 38, R), "red");
assert.equal(statusOf(38, 0.69, null, 38, R), "red");
assert.equal(statusOf(38, 0.7, null, 38, R), "yellow");
assert.equal(statusOf(38, 5 / 6, null, 38, R), "yellow");
assert.equal(statusOf(38, 0.85, null, 38, R), "green");
assert.equal(statusOf(40, 1, 0.89, 38, R), "red");
assert.equal(statusOf(40, 1, 0.95, 38, R), "yellow");
assert.equal(statusOf(40, null, null, 38, R), "green");   // hours-only person
assert.equal(statusOf(36, 1, null, 35, R), "green");      // per-person floor override

// Min / cap guidance on planned tasks
assert.deepEqual(minCap(15, R), { min: 3, cap: 8 });
assert.deepEqual(minCap(5, R), { min: 1, cap: 3 });
assert.deepEqual(minCap(20, R), { min: 4, cap: 10 });
assert.equal(minCap(null, R), null);

// Weeks in Philippine time
assert.equal(mondayOf("2026-12-06"), "2026-11-30");
assert.equal(closesAt("2026-11-23").toISOString(), "2026-11-30T04:00:00.000Z");
assert.equal(currentWeek(new Date("2026-12-06T17:00:00Z")), "2026-12-07");

console.log("scoring tests passed");
