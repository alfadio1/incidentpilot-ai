import type {
  IncidentScenario,
  EvidenceCategory,
} from "./scenarios";

export type CriterionGroup =
  | "rootCause"
  | "mitigation";

export interface GradingCriterion {
  id: string;
  group: CriterionGroup;
  description: string;
  points: number;
}

export interface CriterionDecision {
  id: string;
  met: boolean;
  supportingQuote: string;
}

export interface ScoreBreakdown {
  rootCause: number;
  evidence: number;
  mitigation: number;
  independence: number;
}

export interface GradingOutcome {
  score: number;
  breakdown: ScoreBreakdown;
  feedback: string;
}

interface DiagnosisText {
  rootCause: string;
  mitigation: string;
}

const ROOT_CAUSE_MAX = 40;
const MITIGATION_MAX = 25;
const EVIDENCE_MAX = 20;
const INDEPENDENCE_MAX = 15;
const HINT_PENALTY = 5;

// Convert existing scenario rubrics into structured criteria.
// Criterion IDs and maximum points are controlled by the backend.
export function buildCriteria(
  scenario: IncidentScenario,
): GradingCriterion[] {
  function parseGroup(
    entries: readonly string[],
    group: CriterionGroup,
    prefix: string,
    expectedTotal: number,
  ): GradingCriterion[] {
    const criteria = entries.map((entry, index) => {
      const match = entry.match(
        /^(.+):\s*(\d+)\s+points?\.?$/i,
      );

      if (!match) {
        throw new Error(
          `Invalid rubric criterion: ${group}-${index + 1}`,
        );
      }

      const points = Number(match[2]);

      if (!Number.isInteger(points) || points <= 0) {
        throw new Error("Invalid criterion point value");
      }

      return {
        id: `${prefix}-${index + 1}`,
        group,
        description: match[1].trim(),
        points,
      };
    });

    const total = criteria.reduce(
      (sum, criterion) => sum + criterion.points,
      0,
    );

    if (total !== expectedTotal) {
      throw new Error(
        `Invalid rubric total for ${group}`,
      );
    }

    return criteria;
  }

  return [
    ...parseGroup(
      scenario.evaluationRubric.rootCause,
      "rootCause",
      "RC",
      ROOT_CAUSE_MAX,
    ),

    ...parseGroup(
      scenario.evaluationRubric.mitigation,
      "mitigation",
      "MT",
      MITIGATION_MAX,
    ),
  ];
}

// Normalize text for supporting quote validation.
function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// Reject incomplete, duplicate or unexpected AI decisions.
// Positive decisions must quote the corresponding submission.
export function validateDecisions(
  value: unknown,
  criteria: readonly GradingCriterion[],
  diagnosis: DiagnosisText,
): CriterionDecision[] {
  if (!Array.isArray(value)) {
    throw new Error("Invalid criterion decisions");
  }

  if (value.length !== criteria.length) {
    throw new Error("Incomplete criterion evaluation");
  }

  const criterionMap = new Map(
    criteria.map((criterion) => [
      criterion.id,
      criterion,
    ]),
  );

  const seen = new Set<string>();
  const decisions: CriterionDecision[] = [];

  for (const item of value) {
    if (
      typeof item !== "object" ||
      item === null ||
      typeof item.id !== "string" ||
      typeof item.met !== "boolean" ||
      typeof item.supportingQuote !== "string"
    ) {
      throw new Error("Invalid criterion decision");
    }

    const criterion = criterionMap.get(item.id);

    if (!criterion || seen.has(item.id)) {
      throw new Error(
        "Unknown or duplicate criterion ID",
      );
    }

    const supportingQuote =
      item.supportingQuote.trim();

    if (supportingQuote.length > 2000) {
      throw new Error("Supporting quote is too long");
    }

    if (item.met) {
      const submission = normalizeText(
        diagnosis[criterion.group],
      );

      const quote = normalizeText(supportingQuote);

      if (
        quote.length < 3 ||
        !submission.includes(quote)
      ) {
        throw new Error(
          "Supporting quote is absent from submission",
        );
      }
    } else if (supportingQuote !== "") {
      throw new Error(
        "Unmet criteria must have an empty quote",
      );
    }

    seen.add(item.id);

    decisions.push({
      id: item.id,
      met: item.met,
      supportingQuote,
    });
  }

  return decisions;
}

// Calculate all points using backend-controlled values.
// The model cannot supply or override numerical scores.
export function calculateGrade(
  criteria: readonly GradingCriterion[],
  decisions: readonly CriterionDecision[],
  inspected: readonly EvidenceCategory[],
  hintsUsed: number,
): GradingOutcome {
  const decisionMap = new Map(
    decisions.map((decision) => [
      decision.id,
      decision,
    ]),
  );

  let rootCause = 0;
  let mitigation = 0;

  const metCriteria: GradingCriterion[] = [];
  const missedCriteria: GradingCriterion[] = [];

  for (const criterion of criteria) {
    const decision = decisionMap.get(criterion.id);

    if (!decision) {
      throw new Error("Missing criterion decision");
    }

    if (decision.met) {
      if (criterion.group === "rootCause") {
        rootCause += criterion.points;
      } else {
        mitigation += criterion.points;
      }

      metCriteria.push(criterion);
    } else {
      missedCriteria.push(criterion);
    }
  }

  // Count only valid, distinct evidence categories.
  const validEvidence = new Set(
    inspected.filter(
      (category) =>
        category === "metrics" ||
        category === "logs" ||
        category === "changes",
    ),
  );

  const evidence = Math.min(
    EVIDENCE_MAX,
    Math.round(
      (validEvidence.size / 3) * EVIDENCE_MAX,
    ),
  );

  const normalizedHints = Number.isFinite(hintsUsed)
    ? Math.max(0, Math.floor(hintsUsed))
    : 0;

  const independence = Math.max(
    0,
    INDEPENDENCE_MAX -
      normalizedHints * HINT_PENALTY,
  );

  const breakdown: ScoreBreakdown = {
    rootCause,
    evidence,
    mitigation,
    independence,
  };

  const score =
    rootCause +
    evidence +
    mitigation +
    independence;

  // Generate feedback from the same decisions used for scoring.
  const feedbackSections: string[] = [];

  if (missedCriteria.length === 0) {
    feedbackSections.push(
      "Your diagnosis satisfies all root cause and mitigation criteria.",
    );
  } else {
    if (metCriteria.length > 0) {
      feedbackSections.push(
        "Your diagnosis demonstrates several correct observations and technical decisions.",
      );
    } else {
      feedbackSections.push(
        "Your diagnosis does not yet establish the expected root cause or mitigation strategy.",
      );
    }

    feedbackSections.push(
      "Criteria satisfied:",
      ...metCriteria.map(
        (criterion) =>
          `• ${criterion.description} (+${criterion.points} points)`,
      ),
    );

    if (metCriteria.length === 0) {
      feedbackSections.push(
        "No technical criteria were satisfied.",
      );
    }

    feedbackSections.push(
      "Areas for improvement:",
      ...missedCriteria.map(
        (criterion) =>
          `• ${criterion.description} (${criterion.points} points not awarded)`,
      ),
    );
  }

  feedbackSections.push(
    `Evidence inspection: ${validEvidence.size}/3 categories reviewed (${evidence}/20 points).`,

    `Independence: ${normalizedHints} hint(s) used (${independence}/15 points).`,
  );

  return {
    score,
    breakdown,
    feedback: feedbackSections.join("\n\n"),
  };
}