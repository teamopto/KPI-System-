import { createContext, useContext } from "react";
import type { Snapshot } from "./types.ts";

export type AppCtx = {
  snap: Snapshot;
  week: string;
  setWeek: (w: string) => void;
  actor: string;
  /** Runs a change, reloads data, and shows the result. Resolves true on success. */
  run: (fn: () => Promise<unknown>, success?: string) => Promise<boolean>;
  notify: (msg: string, err?: boolean) => void;
};

export const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside provider");
  return v;
}

export function readLocal(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function writeLocal(key: string, value: string | null) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* storage blocked: the app still works, it just won't remember */ }
}
