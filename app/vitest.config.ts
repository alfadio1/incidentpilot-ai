import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      config: true,

      // Never use production or remote AI bindings.
      remoteBindings: false,

      miniflare: {
        bindings: {
          SESSION_SIGNING_SECRET:
            "incidentpilot-test-secret-not-for-production",

          TURNSTILE_SECRET_KEY:
            "1x0000000000000000000000000000000AA",
        },
      },
    }),
  ],

  test: {
    name: "integration",
    include: ["tests/integration/**/*.test.ts"],

    clearMocks: true,
    restoreMocks: true,

    testTimeout: 15000,
  },
});