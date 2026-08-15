import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  // Relative asset paths so the built dist/ works from any subpath on a
  // static host (Netlify), and so HashRouter doesn't need SPA redirect
  // rules -- every route lives after "#" and resolves against index.html.
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // Read VITE_* vars from the monorepo root .env instead of apps/web/.env,
  // so web and mobile share one env file.
  envDir: path.resolve(__dirname, "../.."),
  server: {
    port: 5173,
  },
});
