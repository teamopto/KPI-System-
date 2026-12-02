import { useState } from "react";
import { useApp } from "../lib/app.tsx";
import { backend } from "../lib/backend.ts";

type Value = string | number | boolean | null;
export type Col = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "check";
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  hint?: string;
};

type Props = {
  table: string;
  rows: (Record<string, unknown> & { id: string; active?: boolean })[];
  cols: Col[];
  blank: Record<string, Value>;
  addLabel: string;
  noun: string;
};

const show = (v: unknown) => (v == null ? "" : String(v));

function coerce(col: Col, raw: string | boolean): Value {
  if (col.type === "check") return !!raw;
  const s = String(raw).trim();
  if (col.type === "number") return s === "" ? null : Number(s);
  if (col.type === "select") return s === "" ? null : s;
  return s;
}

/** A table where each row edits in place and saves on its own. Nothing is deleted; untick Active instead. */
export default function EditTable({ table, rows, cols, blank, addLabel, noun }: Props) {
  const { actor, run } = useApp();
  const [drafts, setDrafts] = useState<Record<string, Record<string, Value>>>({});
  const [adding, setAdding] = useState<Record<string, Value> | null>(null);

  const missing = (r: Record<string, unknown>) => cols.some((c) => c.required && show(r[c.key]) === "");

  const field = (c: Col, value: unknown, set: (v: Value) => void, label: string) => {
    if (c.type === "check")
      return <input type="checkbox" aria-label={label} checked={!!value} onChange={(e) => set(e.target.checked)} />;
    if (c.type === "select")
      return (
        <select className="field" aria-label={label} value={show(value)} onChange={(e) => set(coerce(c, e.target.value))}>
          {!c.required && <option value="">—</option>}
          {c.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    return (
      <input
        className={"field" + (c.type === "number" ? " n" : "")} aria-label={label}
        type={c.type === "number" ? "number" : "text"} step="any" min={c.type === "number" ? 0 : undefined}
        placeholder={c.placeholder} value={show(value)} onChange={(e) => set(coerce(c, e.target.value))}
      />
    );
  };

  const saveRow = async (id: string) => {
    const patch = drafts[id];
    const ok = await run(() => backend.update(table, id, { ...patch, updated_by: actor }), `${noun} saved`);
    if (ok) setDrafts(({ [id]: _, ...rest }) => rest);
  };

  const saveNew = async () => {
    if (!adding) return;
    const ok = await run(() => backend.insert(table, { ...adding, updated_by: actor }), `${noun} added`);
    if (ok) setAdding(null);
  };

  return (
    <div className="scroll">
      <table className="edit-table">
        <thead>
          <tr>
            {cols.map((c) => <th key={c.key} title={c.hint}>{c.label}</th>)}
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const d = drafts[row.id];
            const merged = { ...row, ...d };
            return (
              <tr key={row.id} className={(d ? "dirty " : "") + (merged.active === false ? "inactive" : "")}>
                {cols.map((c) => (
                  <td key={c.key}>
                    {field(c, merged[c.key], (v) => setDrafts((s) => ({ ...s, [row.id]: { ...s[row.id], [c.key]: v } })), `${c.label} for ${show(row[cols[0].key])}`)}
                  </td>
                ))}
                <td style={{ whiteSpace: "nowrap" }}>
                  {d && (
                    <>
                      <button className="btn sm" disabled={missing(merged)} onClick={() => saveRow(row.id)}>Save</button>{" "}
                      <button className="btn sm line" onClick={() => setDrafts(({ [row.id]: _, ...rest }) => rest)}>Undo</button>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
          {adding && (
            <tr className="new">
              {cols.map((c) => (
                <td key={c.key}>{field(c, adding[c.key], (v) => setAdding((s) => ({ ...s!, [c.key]: v })), `New ${noun.toLowerCase()} ${c.label}`)}</td>
              ))}
              <td style={{ whiteSpace: "nowrap" }}>
                <button className="btn sm" disabled={missing(adding)} onClick={saveNew}>Add</button>{" "}
                <button className="btn sm line" onClick={() => setAdding(null)}>Cancel</button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {!adding && <p><button className="btn sm line" onClick={() => setAdding({ ...blank })}>+ {addLabel}</button></p>}
    </div>
  );
}
