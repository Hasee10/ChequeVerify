import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), tailwind()],
  optimizeDeps: { include: ["leafthrough/react"] },
  build: {
    rollupOptions: {
      input: {
        app: fileURLToPath(new URL("./index.html", import.meta.url)),
        lightStudy: fileURLToPath(
          new URL("./light-study/index.html", import.meta.url),
        ),
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    // assistant/ is server-only (the Pip service and its knowledge files): never serve it to the browser.
    // Vite's defaults are repeated because setting deny replaces them.
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/assistant/**", "**/api/*.py", "**/frontend/samples/**", "**/.demo-data/**", "**/.venv-data/**"] },
    // Pip's answers: Vercel runs api/pip.py in production; locally `py -3.11 -m pipkb serve` runs the same handler.
    proxy: { "/api/pip": "http://127.0.0.1:8100" },
  },
  preview: { proxy: { "/api/pip": "http://127.0.0.1:8100" } },
  test: { environment: "node", include: ["tests/**/*.test.{ts,tsx}"] },
});
