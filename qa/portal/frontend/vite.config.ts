import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { previewHeaders } from "./security-headers";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    target: "es2023",
    sourcemap: true,
    // The Firebase SDK chunk (about 550 kB) is loaded lazily after the first paint;
    // the public landing chunk is a few kB. Warn only above that known size.
    chunkSizeWarningLimit: 600,
  },
  server: { host: "127.0.0.1" },
  // Production headers and CSP (firebase.json) on the preview the end-to-end tests run against.
  preview: {
    headers: previewHeaders(fileURLToPath(new URL("../firebase.json", import.meta.url)), [
      "http://127.0.0.1:8080",
      "http://127.0.0.1:9099",
      "http://localhost:8080",
      "http://localhost:9099",
    ]),
  },
});
