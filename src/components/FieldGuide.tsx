// What each number means, one per line. Used under the entry form and in the Guide tab.

type Field = { name: string; text: string; scored?: boolean };

export const TASK_FIELDS: Field[] = [
  { name: "Planned", text: "Tasks due this week, plus overdue ones still open. Each recurring task counts once.", scored: true },
  { name: "Completed", text: "Planned tasks the lead marked Done by Friday end of shift, however many reverts it took. A recurring task counts only if every occurrence that week was done.", scored: true },
  { name: "Reverted", text: "Times a lead sent a task back. A task sent back twice counts 2.", scored: false },
  { name: "Additional", text: "Tasks the client added after the week started. If they're due this week, count them in Planned too.", scored: false },
];

export const OTHER_FIELDS: Field[] = [
  { name: "Handed in", text: "Tech leads: tasks moved to For review for you before your hand-in cutoff.", scored: true },
  { name: "Checked on time", text: "Tech leads: of those, how many you approved or reverted by Friday end of shift.", scored: true },
  { name: "Hours logged", text: "Total hours worked this week, across all clients and internal work.", scored: true },
];

export default function FieldGuide({ fields = TASK_FIELDS, showScored = false }: { fields?: Field[]; showScored?: boolean }) {
  return (
    <dl className="fields">
      {fields.map((f) => (
        <div key={f.name} className="field-row">
          <dt>{f.name}</dt>
          <dd>
            {f.text}
            {showScored && f.scored === false && <span className="tag blank" style={{ marginLeft: 6 }}>not scored</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
