// Builds dist-single/optogrow-kpi.html: the whole app in one file, with a
// KPI_CONFIG block at the top for the Supabase URL and publishable key.
// Usage: npm run build:single
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dist = "dist";
let html = readFileSync(join(dist, "index.html"), "utf8");
const assets = readdirSync(join(dist, "assets"));
const js = assets.find((f) => f.endsWith(".js"));
const css = assets.find((f) => f.endsWith(".css"));

let code = readFileSync(join(dist, "assets", js), "utf8");
code = code.replaceAll("</script", "<\\/script"); // keep the inline script from ending early
const style = readFileSync(join(dist, "assets", css), "utf8");

const config = `<script>
/* ===== Optogrow KPI settings: paste your two Supabase values here =====
   Supabase > Project Settings > API Keys (or the green Connect button).
   Use the publishable / anon key. Never the secret or service_role key.
   Leave the placeholders to run in demo mode (data saved in the browser only). */
window.KPI_CONFIG = {
  supabaseUrl: "PASTE_SUPABASE_URL_HERE",
  supabaseKey: "PASTE_SUPABASE_PUBLISHABLE_KEY_HERE"
};
</script>`;

html = html
  .replace(/<link rel="icon"[^>]*>\s*/g, "")
  .replace(/<link rel="apple-touch-icon"[^>]*>\s*/g, "")
  .replace(/<script type="module" crossorigin src="[^"]+"><\/script>/, () => "")
  .replace(/<link rel="stylesheet" crossorigin href="[^"]+">/, () => `<style>\n${style}\n</style>`)
  .replace('<meta charset="utf-8">', () => `<meta charset="utf-8">\n${config}`)
  .replace("</body>", () => `<script type="module">\n${code}\n</script>\n</body>`);

mkdirSync("dist-single", { recursive: true });
writeFileSync("dist-single/optogrow-kpi.html", html);
console.log(`dist-single/optogrow-kpi.html  ${(html.length / 1024).toFixed(0)} KB`);
