import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
  test: {
    environment: "node",
    // The Expo app runs its own tests (mobile/vitest.config.mts).
    // .claude can hold copies of the repo (git worktrees) with their own tests.
    exclude: ["**/node_modules/**", "mobile/**", ".claude/**"],
  },
});
