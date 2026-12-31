import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "unit",
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],

    clearMocks: true,
    restoreMocks: true,

    coverage: {
      provider: "v8",

      reporter: ["text", "html", "lcov"],

      include: [
        "worker/grading.ts",
        "worker/security.ts",
        "worker/scenarios.ts",
        "worker/evaluation.ts",
        "worker/ai.ts",
      ],

      reportsDirectory: "coverage/unit",

      thresholds: {
        statements: 85,
        branches: 80,
        functions: 85,
        lines: 85,
      },
    },
  },
});