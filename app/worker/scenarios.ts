
export type EvidenceCategory = "metrics" | "logs" | "changes";

export interface IncidentScenario {
  id: string;
  title: string;
  alert: string;
  description: string;
  evidence: Record<EvidenceCategory, readonly string[]>;
  technicalGuidance: Record<EvidenceCategory, readonly string[]>;
  hints: readonly string[];
  rootCause: string;
  recommendedAction: string;
  evaluationRubric: {
    rootCause: readonly string[];
    mitigation: readonly string[];
  };
}

export const checkoutIncident: IncidentScenario = {
  id: "checkout-connection-leak",
  title: "Checkout API: connections exhausted",

  alert:
    "Checkout errors reached 18% at 14:07 UTC. Response time rose from 250 ms to 4.2 seconds.",

  description:
    "You are the on-call engineer responsible for the checkout service. Investigate the production incident, identify its root cause, and recommend a mitigation strategy.",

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

  // Authoritative interpretations supplied to the AI mentor.
  technicalGuidance: {
    metrics: [
      "100/100 database connections means the connection pool is exhausted.",
      "Database CPU at 28% is relatively low, not high.",
      "Checkout API CPU at 35% is relatively low, not high.",
      "Neither CPU metric indicates CPU saturation.",
      "Checkout traffic is normal. There is no observed traffic spike.",
      "240 waiting requests indicate a connection acquisition bottleneck.",
      "The evidence does not establish why the pool is exhausted.",
    ],

    logs: [
      "Connection acquisition is timing out.",
      "Payment validation failures may be relevant to connection cleanup.",
      "Investigate whether failed requests release acquired resources.",
    ],

    changes: [
      "The deployment occurred before the incident alert.",
      "The release modified database connection acquisition.",
      "Investigate the relationship between the release and connection growth.",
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

  // Private criteria used only during final evaluation.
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

export function isEvidenceCategory(
  value: unknown,
): value is EvidenceCategory {
  return (
    value === "metrics" ||
    value === "logs" ||
    value === "changes"
  );
}
