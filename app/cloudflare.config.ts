import {
  bindings,
  exports as cloudflareExports,
  type CloudflareConfig,
} from "cf/config";

export default {
  worker: {
    name: "incidentpilot-ai",
    compatibilityDate: "2026-12-17",
    entrypoint: "./worker/index.ts",

    observability: {
      enabled: true,
    },

    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },

    env: {
      AI: bindings.ai({
        dev: { remote: true },
      }),

      SESSION_SIGNING_SECRET: bindings.secret(),
      TURNSTILE_SECRET_KEY: bindings.secret(),
    },

    exports: {
      IncidentSession: cloudflareExports.durableObject({
        storage: "sqlite",
      }),

      UsageGuard: cloudflareExports.durableObject({
        storage: "sqlite",
      }),
    },
  },
} satisfies CloudflareConfig;