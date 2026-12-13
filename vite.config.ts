import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// `npm run dev`: Vite on 5173 proxies /api and /ws to the server on 8787.
// `netlify dev` (8888) runs both itself and ignores this proxy.
const api = process.env.API_ORIGIN ?? "http://localhost:8787";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@shared": fileURLToPath(new URL("./shared", import.meta.url)) } },
  server: {
    port: 5173,
    proxy: {
      "/api": api,
      "/mcp": api,
      "/ws": { target: api.replace(/^http/, "ws"), ws: true },
    },
  },
});
