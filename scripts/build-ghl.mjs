// Wraps dist-ghl/kpi.js into dist-ghl/ghl-custom-code.html: one block to paste
// into a GoHighLevel Custom Code element. Usage: npm run build:ghl
import { readFileSync, writeFileSync } from "node:fs";

const code = readFileSync("dist-ghl/kpi.js", "utf8").replaceAll("</script", "<\\/script");
const block = `<!-- ===== Optogrow Team KPIs: paste this WHOLE block into one Custom Code element ===== -->
<div id="optogrow-kpi"></div>
<script>
/* Paste your two Supabase values here (Supabase > Connect, or Project Settings > API Keys).
   Use the publishable / anon key, never the secret or service_role key.
   Leave the placeholders to run in demo mode (data saved in the browser only). */
window.KPI_CONFIG = {
  supabaseUrl: "PASTE_SUPABASE_URL_HERE",
  supabaseKey: "PASTE_SUPABASE_PUBLISHABLE_KEY_HERE"
};
</script>
<script>
${code}
</script>
<!-- ===== end of Optogrow Team KPIs ===== -->
`;
writeFileSync("dist-ghl/ghl-custom-code.html", block);
console.log(`dist-ghl/ghl-custom-code.html  ${(Buffer.byteLength(block) / 1024).toFixed(0)} KB`);
