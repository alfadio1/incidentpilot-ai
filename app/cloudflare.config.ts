import type { CloudflareConfig } from "cf/config";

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
  },
} satisfies CloudflareConfig;