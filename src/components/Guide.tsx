// The Guide tab: how the system works, as flows. Targets are read from the
// current settings, so the guide stays right when the targets change.
import { useApp } from "../lib/app.tsx";
import { pct } from "../lib/scoring.ts";
import FieldGuide, { OTHER_FIELDS, TASK_FIELDS } from "./FieldGuide.tsx";

const WEEK = [
  { when: "Monday", title: "Week opens", text: "Tasks get due dates 1 to 3 days out. Work and log as you go." },
  { when: "During the week", title: "Hand in before the cutoff", text: "Move each task to For review before your lead's hand-in cutoff." },
  { when: "Friday end of shift", title: "Lead approves or reverts", text: "Marked Done by now = Completed. Anything else isn't done this week." },
  { when: "Monday morning", title: "Log your week", text: "Planned, Completed, Reverted and Additional per client, plus your hours." },
  { when: "Monday L10", title: "Review", text: "Go through the roster. Raise a second Off track week at IDS." },
  { when: "Monday 12:00 PHT", title: "Entries close", text: "Later edits still save, but the change log marks them late.", key: true },
  { when: "After review", title: "Week is locked", text: "Nico locks the week. It's read-only until unlocked." },
];

const STEPS = [
  { title: "Pick your name", text: "Choose yourself in “You are” at the top. Once per device." },
  { title: "Tap your row", text: "On This week, tap your name to open your entry panel." },
  { title: "Fill each client", text: "Planned, Completed, Reverted, Additional. Blank counts as 0." },
  { title: "Add your hours", text: "Total hours for the week. Half hours are fine." },
  { title: "Check and save", text: "Read the live score and any warnings, then Save week." },
];

export default function Guide() {
  const { snap } = useApp();
  const r = snap.rules;

  return (
    <section className="guide">
      <h2 className="sec">How the KPI system works</h2>
      <p className="lede">
        Log what was due and what got approved, per client, plus your hours. The app works out the score and status.
        Targets on this page come from Settings, so they're always the ones in use.
      </p>

      <h3 className="guide-h">1. Your week at a glance</h3>
      <ol className="flow">
        {WEEK.map((s, i) => (
          <li key={s.title} className={"step" + (s.key ? " key" : "")}>
            <span className="badge" aria-hidden="true">{i + 1}</span>
            <span className="when">{s.when}</span>
            <strong>{s.title}</strong>
            <span className="text">{s.text}</span>
          </li>
        ))}
      </ol>

      <h3 className="guide-h">2. How a task is counted</h3>
      <div className="card journey-card">
        <div className="journey" aria-label="Task statuses in ClickUp: Ongoing, then For review, then Done">
          <span className="stage">Ongoing</span>
          <span className="arrow" aria-hidden="true">→</span>
          <span className="stage">For review</span>
          <span className="arrow" aria-hidden="true">→</span>
          <span className="stage done">Done by Friday end of shift</span>
        </div>
        <div className="loop">
          <strong>Sent back?</strong> The lead reverts it to Ongoing and the builder fixes it. Each time adds 1 to
          <b> Reverted</b>. It can still be Completed if it's Done by Friday end of shift.
        </div>
        <div className="outcomes">
          <div className="outcome ok"><b>1 point</b><span>Done by Friday end of shift, however many reverts</span></div>
          <div className="outcome bad"><b>0 points</b><span>Still Ongoing, For review or reverted at the cutoff</span></div>
          <div className="outcome"><b>Recurring</b><span>1 point only if every occurrence that week was done</span></div>
        </div>
      </div>

      <h3 className="guide-h">3. The numbers you enter</h3>
      <div className="card">
        <FieldGuide fields={TASK_FIELDS} showScored />
        <FieldGuide fields={OTHER_FIELDS} />
      </div>

      <h3 className="guide-h">4. How your week is scored</h3>
      <div className="card">
        <div className="formula" aria-label="Task completion equals Completed divided by Planned">
          <span>Task completion</span>
          <span aria-hidden="true">=</span>
          <span className="frac"><span>Completed</span><span>Planned</span></span>
        </div>
        <p className="note">
          All clients are added together: 7 of 8 tasks = 88%. Each client's own % is shown too, but the status comes from
          the overall score.
        </p>
        <div className="ladder">
          <div className="rung"><span className="pill blank">Not logged</span><span>No hours entered. Counts as a miss.</span></div>
          <div className="rung"><span className="pill red">Off track</span><span>Under {r.hoursFloor} hours, or completion under {pct(r.qualityRed)}, or a lead's checks under {pct(r.checksRed)}.</span></div>
          <div className="rung"><span className="pill yellow">Watch</span><span>Completion under {pct(r.qualityGreen)}, or a lead's checks under {pct(r.checksGreen)}.</span></div>
          <div className="rung"><span className="pill green">On track</span><span>At least {r.hoursFloor} hours and every target met.</span></div>
        </div>
        <p className="note">The first row that matches decides the status. Two Off track weeks in a row get flagged for IDS.</p>
      </div>

      <h3 className="guide-h">5. Logging in five steps</h3>
      <ol className="flow steps5">
        {STEPS.map((s, i) => (
          <li key={s.title} className="step">
            <span className="badge" aria-hidden="true">{i + 1}</span>
            <strong>{s.title}</strong>
            <span className="text">{s.text}</span>
          </li>
        ))}
      </ol>

      <h3 className="guide-h">6. Fixing a mistake</h3>
      <div className="card">
        <dl className="fields">
          <div className="field-row"><dt>Before close</dt><dd>Open the row, change the number, save. As often as you need.</dd></div>
          <div className="field-row"><dt>After close</dt><dd>Edits still save and count, but show as late in the change log. Tell your lead or Nico why.</dd></div>
          <div className="field-row"><dt>Locked week</dt><dd>Boxes are greyed out. Ask Nico to unlock it, fix it, then lock it again.</dd></div>
          <div className="field-row"><dt>Wrong client</dt><dd>Nothing can be deleted. Set that line to 0 and enter the work on the right client.</dd></div>
        </dl>
      </div>
    </section>
  );
}
