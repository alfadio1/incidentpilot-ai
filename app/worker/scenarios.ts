export type EvidenceCategory = "metrics" | "logs" | "changes";

export type ScenarioDifficulty = "Intermediate" | "Advanced";

export interface IncidentScenario {
  id: string;
  title: string;
  category: string;
  difficulty: ScenarioDifficulty;
  alert: string;
  description: string;

  evidence: Record<EvidenceCategory, readonly string[]>;

  technicalGuidance: Record<
    EvidenceCategory,
    readonly string[]
  >;

  hints: readonly string[];
  rootCause: string;
  recommendedAction: string;

  evaluationRubric: {
    rootCause: readonly string[];
    mitigation: readonly string[];
  };
}

// Scenario 1: Database connection leak.
export const checkoutIncident: IncidentScenario = {
  id: "checkout-connection-leak",
  title: "Checkout API: connections exhausted",
  category: "Database reliability",
  difficulty: "Intermediate",

  alert:
    "Checkout errors reached 18% at 14:07 UTC. Response time rose from 250 ms to 4.2 seconds.",

  description:
    "Investigate a production checkout failure, identify its root cause, and recommend a mitigation strategy.",

  evidence: {
    metrics: [
      "Database connections in use: 100/100",
      "Requests waiting for a connection: 240",
      "Connection usage rose steadily after 14:02 UTC",
      "Database CPU utilization: 28%",
      "Checkout API CPU utilization: 35%",
      "Checkout traffic remains within its normal range",
    ],

    logs: [
      "14:06:41 ERROR Timeout waiting 3000 ms for a database connection",
      "14:06:44 ERROR Checkout request failed: connection pool exhausted",
      "14:06:48 WARN Payment validation failed before connection cleanup",
      "14:07:02 ERROR Unable to acquire database connection",
    ],

    changes: [
      "14:02 UTC: checkout-api version 2.4.1 deployed",
      "The release changed how checkout requests acquire database connections",
      "The new payment validation error path bypasses connection cleanup",
      "No database configuration or infrastructure changes were recorded",
    ],
  },

  technicalGuidance: {
    metrics: [
      "100/100 database connections indicates pool exhaustion.",
      "Database CPU at 28% is relatively low.",
      "Checkout API CPU at 35% is relatively low.",
      "Neither CPU metric indicates CPU saturation.",
      "Traffic remains within its normal range.",
      "240 waiting requests indicate a connection acquisition bottleneck.",
      "Metrics alone do not establish why the pool is exhausted.",
    ],

    logs: [
      "Connection acquisition is timing out.",
      "Payment validation failures may be related to resource cleanup.",
      "Investigate whether failed requests release acquired connections.",
    ],

    changes: [
      "The deployment occurred before the incident alert.",
      "The release modified connection acquisition.",
      "Investigate the relationship between deployment and connection growth.",
      "Temporal correlation alone does not prove causation.",
    ],
  },

  hints: [
    "Compare database connection utilization with CPU utilization. Is the database itself overloaded?",

    "Correlate the deployment timestamp with connection growth. Examine how failed requests release database connections.",
  ],

  rootCause:
    "Version 2.4.1 introduced a database connection leak because failed payment validation requests bypass connection cleanup, eventually exhausting the connection pool.",

  recommendedAction:
    "Roll back checkout-api to the previous stable version, verify connection pool recovery, and fix connection cleanup before redeployment.",

  evaluationRubric: {
    rootCause: [
      "Identifies database connection exhaustion: 10 points.",
      "Identifies a connection leak rather than CPU saturation: 10 points.",
      "Connects the incident to version 2.4.1: 10 points.",
      "Identifies failed payment validation bypassing cleanup: 10 points.",
    ],

    mitigation: [
      "Recommends rollback or equivalent safe containment: 10 points.",
      "Recommends fixing connection cleanup: 10 points.",
      "Recommends monitoring and verifying recovery: 5 points.",
    ],
  },
};

// Scenario 2: Distributed retry amplification.
export const gatewayIncident: IncidentScenario = {
  id: "gateway-retry-cascade",
  title: "Gateway: upstream timeout cascade",
  category: "Distributed systems",
  difficulty: "Advanced",

  alert:
    "Gateway HTTP 503 responses reached 32% at 09:18 UTC. P99 latency increased from 180 ms to 8.6 seconds.",

  description:
    "Investigate cascading failures across a distributed service architecture and determine how to restore service availability.",

  evidence: {
    metrics: [
      "Gateway error rate: 32%",
      "Gateway worker threads in use: 200/200",
      "Inventory service CPU utilization: 96%",
      "Inventory service request amplification: 4.8x",
      "External client traffic remains within its normal range",
      "Inventory service latency increased before gateway saturation",
      "Internal retry traffic increased sharply after 09:10 UTC",
    ],

    logs: [
      "09:12:08 WARN Inventory service request exceeded 500 ms timeout",
      "09:12:09 WARN Gateway retry attempt 3 of 3",
      "09:12:10 WARN Order service retry attempt 2 of 3",
      "09:15:22 ERROR Gateway worker thread pool exhausted",
      "09:18:04 ERROR Upstream unavailable: HTTP 503",
    ],

    changes: [
      "09:05 UTC: gateway version 3.8.0 deployed",
      "09:10 UTC: inventory service experienced elevated query latency",
      "The gateway release increased retry attempts from one to three",
      "Order service independently retries failed inventory requests",
      "Retries execute immediately without exponential backoff or jitter",
      "The gateway circuit breaker is disabled",
    ],
  },

  technicalGuidance: {
    metrics: [
      "External client traffic is normal.",
      "Internal request amplification indicates additional downstream traffic.",
      "Inventory CPU at 96% indicates resource saturation.",
      "Gateway thread utilization indicates an exhausted worker pool.",
      "Inventory latency increased before gateway saturation.",
      "Distinguish the initial dependency slowdown from the cascading failure mechanism.",
    ],

    logs: [
      "The inventory dependency is experiencing timeouts.",
      "Both gateway and order service perform retries.",
      "Retries at multiple layers can multiply downstream load.",
      "Worker pool exhaustion prevents the gateway from processing requests normally.",
    ],

    changes: [
      "The gateway release increased retry attempts.",
      "The initial inventory latency increase triggered retries.",
      "Immediate retries can amplify pressure on a degraded dependency.",
      "The disabled circuit breaker allows continued requests to the degraded service.",
    ],
  },

  hints: [
    "Compare external client traffic with internal inventory traffic. What could generate additional requests without additional users?",

    "Examine retry policies across service boundaries. Consider how immediate retries and the absence of a circuit breaker affect an already degraded dependency.",
  ],

  rootCause:
    "An inventory service slowdown triggered retries at both the gateway and order service. The increased gateway retry count, immediate retries without backoff, and disabled circuit breaker amplified downstream traffic, saturated inventory resources, and exhausted gateway worker threads.",

  recommendedAction:
    "Reduce or disable excessive retries and enable circuit breaking or equivalent load shedding. Restore inventory service health, introduce bounded retries with exponential backoff and jitter, coordinate retry budgets across service layers, and monitor latency, error rates, saturation, and request amplification.",

  evaluationRubric: {
    rootCause: [
      "Identifies the initial inventory service slowdown: 10 points.",
      "Identifies retry amplification across multiple service layers: 10 points.",
      "Identifies the increased retry policy and lack of backoff: 10 points.",
      "Connects disabled circuit breaking and resource exhaustion to the cascading failure: 10 points.",
    ],

    mitigation: [
      "Recommends immediate retry reduction, circuit breaking, or load shedding: 10 points.",
      "Recommends bounded retries with backoff, jitter, or coordinated retry budgets: 10 points.",
      "Recommends restoring dependency health and monitoring recovery: 5 points.",
    ],
  },
};

// Scenario 3: Authentication key rotation failure.
export const authenticationIncident: IncidentScenario = {
  id: "auth-signing-key-mismatch",
  title: "Authentication API: signing key mismatch",
  category: "Application security",
  difficulty: "Intermediate",

  alert:
    "Authenticated API requests began returning HTTP 401 at 16:04 UTC. Authentication failure rate reached 41%.",

  description:
    "Investigate an authentication outage following a security configuration change and restore access without weakening token validation.",

  evidence: {
    metrics: [
      "Authentication failure rate: 41%",
      "Token issuance success rate: 99.8%",
      "Authentication service CPU utilization: 24%",
      "JWKS endpoint availability: 100%",
      "Failures primarily affect recently issued access tokens",
      "Previously issued tokens continue to validate successfully",
      "External authentication traffic remains within its normal range",
    ],

    logs: [
      "16:04:02 INFO Access token issued with kid key-2026-12-b",
      "16:04:03 ERROR JWT validation failed: signing key ID not found",
      "16:04:07 WARN Cached JWKS contains key-2026-12-a only",
      "16:05:11 INFO Previously issued token validated successfully",
      "16:06:24 ERROR HTTP 401: unable to resolve token signing key",
    ],

    changes: [
      "16:00 UTC: scheduled JWT signing key rotation initiated",
      "16:02 UTC: identity service began signing tokens with the new key",
      "16:03 UTC: JWKS endpoint published the new public key",
      "API gateway caches JWKS responses for 24 hours",
      "Gateway does not refresh JWKS when encountering an unknown key ID",
      "The previous public key remains available during the rotation period",
    ],
  },

  technicalGuidance: {
    metrics: [
      "Token issuance remains healthy.",
      "Token validation is failing for recently issued tokens.",
      "The JWKS endpoint is available.",
      "CPU utilization does not indicate resource saturation.",
      "The difference between old and new token validation is significant.",
    ],

    logs: [
      "The JWT kid identifies the signing key used for validation.",
      "New tokens reference a different signing key ID.",
      "The gateway's cached key set does not contain the new public key.",
      "An unknown signing key ID must not bypass signature verification.",
    ],

    changes: [
      "The identity service rotated its signing key.",
      "The new public key is available from the JWKS endpoint.",
      "The gateway retains an older cached key set.",
      "Safe key rotation requires publication and propagation before signing with the new key.",
      "Any refresh-on-unknown-key mechanism should be rate-limited.",
    ],
  },

  hints: [
    "Token issuance is succeeding, but validation is failing. Compare recently issued tokens with previously issued tokens.",

    "Examine the token signing key identifier and the gateway's cached public keys. Consider how key rotation interacts with cache invalidation.",
  ],

  rootCause:
    "The identity service began issuing JWTs signed with a newly rotated key before validators had refreshed their cached JWKS. The gateway's 24-hour cache and absence of refresh-on-unknown-key behavior caused valid newly issued tokens to be rejected.",

  recommendedAction:
    "Refresh the gateway JWKS cache from the trusted identity provider and verify that both valid signing keys are available. If necessary, safely roll back token issuance to the previous valid key. Implement coordinated key rotation, bounded cache lifetimes, rate-limited refresh on unknown key IDs, and monitoring of token validation failures. Never disable signature verification.",

  evaluationRubric: {
    rootCause: [
      "Identifies the signing key rotation: 10 points.",
      "Identifies stale cached JWKS data: 10 points.",
      "Connects the new token key ID to the missing cached public key: 10 points.",
      "Identifies missing refresh behavior or incorrect key rotation sequencing: 10 points.",
    ],

    mitigation: [
      "Recommends trusted JWKS refresh or safe signing-key rollback without disabling validation: 10 points.",
      "Recommends coordinated key rotation, cache improvements, or rate-limited key refresh: 10 points.",
      "Recommends verifying valid token acceptance and monitoring authentication recovery: 5 points.",
    ],
  },
};

// Central scenario registry.
export const scenarios: readonly IncidentScenario[] = [
  checkoutIncident,
  gatewayIncident,
  authenticationIncident,
];

const scenarioRegistry = new Map(
  scenarios.map((scenario) => [scenario.id, scenario]),
);

export function getScenario(
  scenarioId: string,
): IncidentScenario | undefined {
  return scenarioRegistry.get(scenarioId);
}

// Return only information visible before investigation.
export function getPublicScenarios() {
  return scenarios.map(
    ({
      id,
      title,
      category,
      difficulty,
      alert,
      description,
    }) => ({
      id,
      title,
      category,
      difficulty,
      alert,
      description,
    }),
  );
}

export function isEvidenceCategory(
  value: unknown,
): value is EvidenceCategory {
  return (
    value === "metrics" ||
    value === "logs" ||
    value === "changes"
  );
}