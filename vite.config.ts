import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Small images (the logo) are inlined so every build is self-contained.
export default defineConfig({ plugins: [react()], build: { assetsInlineLimit: 10_000 } });
