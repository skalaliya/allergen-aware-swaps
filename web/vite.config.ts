import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative paths, so the build also works from a folder such as GitHub Pages uses.
  base: "./",
  plugins: [react()],
  test: { environment: "jsdom" },
});
