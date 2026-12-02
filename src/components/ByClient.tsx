import { useApp } from "../lib/app.tsx";
import { addCounts, clientWeek, completionOf, NO_COUNTS, pct, rulesFor } from "../lib/scoring.ts";
import { STATUS_LABEL } from "../lib/types.ts";

export default function ByClient() {
  const { snap, week } = useApp();
  const rows = clientWeek(snap, week);
  const rules = rulesFor(snap, week);
  const total = rows.reduce((t, r) => addCounts(t, r.counts), NO_COUNTS);

  return (
    <section>
      <h2 className="sec">Task completion by client</h2>
      <p className="lede">
        Everyone's planned and completed tasks for each client, added together for the selected week.
        On track at {pct(rules.qualityGreen)} or above, off track below {pct(rules.qualityRed)}.
      </p>
      <div className="scroll">
        <table className="grid">
          <thead>
            <tr><th>Client</th><th>Who</th><th>Planned</th><th>Completed</th><th>Not done</th><th>Reverted</th><th>Additional</th><th>Completion</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8}>Nothing logged for this week yet.</td></tr>}
            {rows.map((r) => (
              <tr key={r.client.id}>
                <td>
                  <strong>{r.client.code}</strong>
                  {r.client.name && r.client.name !== r.client.code && <div className="note">{r.client.name}</div>}
                </td>
                <td>{r.who.join(", ") || "—"}</td>
                <td>{r.counts.planned}</td>
                <td>{r.counts.completed}</td>
                <td>{r.counts.planned - r.counts.completed}</td>
                <td>{r.counts.reverted}</td>
                <td>{r.counts.additional}</td>
                <td>
                  <span className={"tag " + r.status}>{pct(r.quality)}</span>
                  <span className="sr-only"> {STATUS_LABEL[r.status]}</span>
                </td>
              </tr>
            ))}
          </tbody>
          {rows.length > 1 && (
            <tfoot>
              <tr>
                <td>Team</td><td /><td>{total.planned}</td><td>{total.completed}</td><td>{total.planned - total.completed}</td>
                <td>{total.reverted}</td><td>{total.additional}</td><td>{pct(completionOf(total))}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}
