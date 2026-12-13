/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const api = "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react()],
  build: { assetsInlineLimit: 0 },          // the content security policy does not allow data: URIs
  server: { proxy: { "/ask": api, "/schema": api, "/health": api } },
  test: { environment: "jsdom", globals: true, setupFiles: "./src/setupTests.ts", include: ["src/**/*.test.{ts,tsx}"] },
});
