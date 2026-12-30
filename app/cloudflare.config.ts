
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

    // Connect the Worker to Cloudflare's hosted AI service.
    env: {
      AI: bindings.ai({
        dev: { remote: true },
      }),
    },

    exports: {
      IncidentSession: cloudflareExports.durableObject({
        storage: "sqlite",
      }),
    },
  },
} satisfies CloudflareConfig;
