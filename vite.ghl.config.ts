// GoHighLevel build: one small JS file (Preact instead of React, Supabase loaded
// from jsDelivr at runtime). Run with: npm run build:ghl
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^react-dom\/client$/, replacement: "preact/compat/client" },
      { find: /^react-dom$/, replacement: "preact/compat" },
      { find: /^react\/jsx-runtime$/, replacement: "preact/jsx-runtime" },
      { find: /^react\/jsx-dev-runtime$/, replacement: "preact/jsx-dev-runtime" },
      { find: /^react$/, replacement: "preact/compat" },
      { find: /^@supabase\/supabase-js$/, replacement: here("./src/lib/supabase-global.ts") },
    ],
  },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: "dist-ghl",
    emptyOutDir: true,
    copyPublicDir: false,
    assetsInlineLimit: 100_000,
    lib: { entry: here("./src/ghl.tsx"), formats: ["iife"], name: "OptogrowKPI", fileName: () => "kpi.js" },
  },
});
