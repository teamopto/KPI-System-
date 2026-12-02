import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { backend, friendly, resetDemo } from "./lib/backend.ts";
import { Ctx, readLocal, writeLocal, type AppCtx } from "./lib/app.tsx";
import type { Snapshot } from "./lib/types.ts";
import { addDays, currentWeek, fmtWeek } from "./lib/weeks.ts";
import { themeTarget } from "./lib/mount.ts";
import logo from "./assets/logo-72.png";
import Roster from "./components/Roster.tsx";
import ByClient from "./components/ByClient.tsx";
import History from "./components/History.tsx";
import Settings from "./components/Settings.tsx";
import Guide from "./components/Guide.tsx";

const TABS = [
  ["team", "This week"],
  ["clients", "By client"],
  ["history", "History"],
  ["settings", "Settings"],
  ["guide", "Guide"],
] as const;
type Tab = (typeof TABS)[number][0];

const tabFromHash = (): Tab => {
  const h = location.hash.replace("#", "");
  return (TABS.find(([k]) => k === h)?.[0] ?? "team") as Tab;
};

type Theme = "auto" | "light" | "dark";
const THEME_LABEL: Record<Theme, string> = { auto: "Auto", light: "Light", dark: "Dark" };

export default function App() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [week, setWeek] = useState(currentWeek());
  const [tab, setTab] = useState<Tab>(tabFromHash());
  const [actor, setActor] = useState(readLocal("kpi-actor") ?? "");
  const [theme, setTheme] = useState<Theme>((readLocal("kpi-theme") as Theme) || "auto");
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);
  const toastTimer = useRef<number>();

  const refresh = useCallback(async () => {
    try {
      setSnap(await backend.loadAll());
      setLoadError(null);
    } catch (e) {
      setLoadError(friendly(e));
    }
  }, []);

  useEffect(() => {
    refresh();
    const onVisible = () => document.visibilityState === "visible" && refresh();
    const onHash = () => setTab(tabFromHash());
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("hashchange", onHash);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("hashchange", onHash);
    };
  }, [refresh]);

  // Layout effect so the colours change in the same frame as the button label.
  useLayoutEffect(() => {
    if (theme === "auto") delete themeTarget().dataset.theme;
    else themeTarget().dataset.theme = theme;
    writeLocal("kpi-theme", theme === "auto" ? null : theme);
  }, [theme]);

  const notify = useCallback((msg: string, err = false) => {
    setToast({ msg, err });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), err ? 6000 : 2600);
  }, []);

  const run = useCallback<AppCtx["run"]>(async (fn, success) => {
    try {
      await fn();
      await refresh();
      if (success) notify(success);
      return true;
    } catch (e) {
      notify(friendly(e), true);
      await refresh();
      return false;
    }
  }, [refresh, notify]);

  const thisWeek = currentWeek();
  // Back goes at least 26 weeks, further if older data exists. Forward stops at this week.
  const firstWeek = useMemo(() => {
    const starts = snap?.weeks.map((w) => w.start_date) ?? [];
    return [addDays(thisWeek, -7 * 26), ...starts].sort()[0];
  }, [snap, thisWeek]);

  const pickTab = (t: Tab) => {
    setTab(t);
    history.replaceState(null, "", location.pathname + location.search + (t === "team" ? "" : "#" + t));
  };

  const ctx: AppCtx | null = snap ? { snap, week, setWeek, actor: actor || "Unknown", run, notify } : null;
  const people = (snap?.people ?? []).filter((p) => p.active).sort((a, b) => a.sort_order - b.sort_order);

  return (
    <>
      <div className="bar">
        <span className="mark" style={{ display: "inline-flex", alignItems: "center", gap: 10, lineHeight: 1 }}>
          <img
            src={logo} width="36" height="36" alt=""
            style={{ display: "block", width: 36, height: 36, borderRadius: 8, flex: "none" }}
          />
          <span style={{ lineHeight: 1 }}>Opto<b>grow</b></span>
        </span>
        <div className="weekpick">
          <button aria-label="Previous week" disabled={week <= firstWeek} onClick={() => setWeek(addDays(week, -7))}>‹</button>
          <span className="label" aria-live="polite">{fmtWeek(week)}</span>
          <button aria-label="Next week" disabled={week >= thisWeek} onClick={() => setWeek(addDays(week, 7))}>›</button>
          {week !== thisWeek && (
            <button className="today" onClick={() => setWeek(thisWeek)}>This week</button>
          )}
        </div>
        {backend.mode === "demo" && <span className="demo-badge" title="No database connected. Data is saved in this browser only.">DEMO</span>}
        <span className="sep" />
        <label className="who-am-i">
          <span className="lbl">You are</span>
          <select aria-label="Your name, for the change log"
            value={actor}
            onChange={(e) => { setActor(e.target.value); writeLocal("kpi-actor", e.target.value || null); }}
          >
            <option value="">pick your name</option>
            {people.map((p) => <option key={p.id} value={p.short_name}>{p.short_name}</option>)}
          </select>
        </label>
        <button
          className="ghost"
          aria-label={`Colour theme: ${THEME_LABEL[theme]}. Click to change.`}
          onClick={() => setTheme(theme === "auto" ? "light" : theme === "light" ? "dark" : "auto")}
        >
          {THEME_LABEL[theme]} theme
        </button>
      </div>

      <div className="wrap">
        <div className="tabs" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => pickTab(k)}>{label}</button>
          ))}
        </div>

        {loadError && (
          <div className="banner err" role="alert">
            <span>Couldn't load the KPI data: {loadError}</span>
            <button className="btn sm line" onClick={refresh}>Try again</button>
          </div>
        )}
        {!snap && !loadError && <div className="loading">Loading…</div>}

        {ctx && (
          <Ctx.Provider value={ctx}>
            {tab === "team" && <Roster />}
            {tab === "clients" && <ByClient />}
            {tab === "history" && <History onOpenWeek={(w) => { setWeek(w); pickTab("team"); }} />}
            {tab === "settings" && <Settings />}
            {tab === "guide" && <Guide />}
          </Ctx.Provider>
        )}

        {backend.mode === "demo" && (
          <p className="legend">
            Demo mode: no database is connected, so changes are saved in this browser only.{" "}
            <button className="linkish" onClick={() => { resetDemo(); location.reload(); }}>Reset demo data</button>
          </p>
        )}
      </div>

      {toast && <div className={"toast" + (toast.err ? " err" : "")} role="status">{toast.msg}</div>}
    </>
  );
}
