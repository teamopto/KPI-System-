// GoHighLevel entry: mounts the app inside a shadow root on the funnel page, so
// the page's styles can't change the app and the app's styles can't leak out.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { backend } from "./lib/backend.ts";
import { setThemeTarget } from "./lib/mount.ts";
import css from "./styles.css?inline";

const FONTS = "https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600&family=Source+Sans+3:ital,wght@0,400;0,600;0,700;1,400&display=swap";
const SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";

const script = document.currentScript;

// The stylesheet is written for a whole page; inside the shadow root the
// wrapper div takes the place of <html> and <body>.
const shadowCss =
  ":host{all:initial;display:block}\n" +
  css.replaceAll(":root", ".kpi-root").replace(/(^|\})\s*body\s*\{/g, "$1.kpi-root{min-height:100vh;") +
  "\n.kpi-root{display:block}";

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Couldn't load " + src));
    document.head.appendChild(s);
  });
}

async function boot() {
  if (!document.querySelector(`link[href="${FONTS}"]`)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONTS;
    document.head.appendChild(link);
  }

  const host =
    document.getElementById("optogrow-kpi") ??
    script?.parentElement?.insertBefore(document.createElement("div"), script) ??
    document.body.appendChild(document.createElement("div"));
  if (host.shadowRoot) return; // already mounted (the element was pasted twice)
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = shadowCss;
  const root = document.createElement("div");
  root.className = "kpi-root";
  shadow.append(style, root);
  setThemeTarget(root);
  try {
    const t = localStorage.getItem("kpi-theme");
    if (t === "light" || t === "dark") root.dataset.theme = t;
  } catch { /* storage blocked */ }

  if (backend.mode === "live" && !(globalThis as { supabase?: unknown }).supabase) {
    try {
      await loadScript(SUPABASE_JS);
    } catch (e) {
      root.innerHTML = `<p style="padding:24px;font-family:sans-serif">${(e as Error).message}. Reload the page to try again.</p>`;
      return;
    }
  }

  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

boot();
