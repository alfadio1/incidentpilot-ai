import { describe, expect, it } from "vitest";

import {
  buildCriteria,
  validateDecisions,
  calculateGrade,
  type CriterionDecision,
} from "../../worker/grading";

import {
  getScenario,
  getPublicScenarios,
} from "../../worker/scenarios";

const scenario = getScenario(
  "checkout-connection-leak",
)!;

const criteria = buildCriteria(scenario);

const diagnosis = {
  rootCause: scenario.rootCause,
  mitigation: scenario.recommendedAction,
};

// Generate controlled evaluator decisions.
// No real AI inference is required.
function makeDecisions(
  met = true,
): CriterionDecision[] {
  return criteria.map((criterion) => ({
    id: criterion.id,
    met,
    supportingQuote: met
      ? diagnosis[criterion.group]
      : "",
  }));
}

describe("Rubric construction", () => {
  it.each(getPublicScenarios().map((s) => s.id))(
    "constructs a valid rubric for %s",
    (id) => {
      const rubric = buildCriteria(getScenario(id)!);

      expect(rubric).toHaveLength(7);

      expect(
        new Set(rubric.map((c) => c.id)).size,
      ).toBe(rubric.length);

      expect(
        rubric
          .filter((c) => c.group === "rootCause")
          .reduce((sum, c) => sum + c.points, 0),
      ).toBe(40);

      expect(
        rubric
          .filter((c) => c.group === "mitigation")
          .reduce((sum, c) => sum + c.points, 0),
      ).toBe(25);
    },
  );

  it("rejects malformed rubric entries", () => {
    const invalid = {
      ...scenario,
      evaluationRubric: {
        ...scenario.evaluationRubric,
        rootCause: ["Invalid rubric"],
      },
    };

    expect(() => buildCriteria(invalid)).toThrow();
  });

  it("rejects incorrect point totals", () => {
    const invalid = {
      ...scenario,
      evaluationRubric: {
        ...scenario.evaluationRubric,
        rootCause: ["Example criterion: 10 points"],
      },
    };

    expect(() => buildCriteria(invalid)).toThrow();
  });

  it("rejects zero-point criteria", () => {
    const invalid = {
      ...scenario,
      evaluationRubric: {
        ...scenario.evaluationRubric,
        rootCause: ["Example criterion: 0 points"],
      },
    };

    expect(() => buildCriteria(invalid)).toThrow();
  });
});

describe("Evaluator decision validation", () => {
  it("accepts valid positive decisions", () => {
    const decisions = makeDecisions();

    expect(
      validateDecisions(
        decisions,
        criteria,
        diagnosis,
      ),
    ).toEqual(decisions);
  });

  it("accepts valid negative decisions", () => {
    const decisions = makeDecisions(false);

    expect(
      validateDecisions(
        decisions,
        criteria,
        diagnosis,
      ),
    ).toEqual(decisions);
  });

  it("rejects non-array decisions", () => {
    expect(() =>
      validateDecisions({}, criteria, diagnosis),
    ).toThrow();
  });

  it("rejects incomplete decisions", () => {
    expect(() =>
      validateDecisions(
        makeDecisions().slice(1),
        criteria,
        diagnosis,
      ),
    ).toThrow();
  });

  it("rejects duplicate criterion IDs", () => {
    const decisions = makeDecisions();

    decisions[1].id = decisions[0].id;

    expect(() =>
      validateDecisions(
        decisions,
        criteria,
        diagnosis,
      ),
    ).toThrow();
  });

  it("rejects unknown criterion IDs", () => {
    const decisions = makeDecisions();

    decisions[0].id = "UNKNOWN";

    expect(() =>
      validateDecisions(
        decisions,
        criteria,
        diagnosis,
      ),
    ).toThrow();
  });

  it("rejects fabricated supporting quotes", () => {
    const decisions = makeDecisions();

    decisions[0].supportingQuote =
      "Fabricated evidence not in the submission.";

    expect(() =>
      validateDecisions(
        decisions,
        criteria,
        diagnosis,
      ),
    ).toThrow();
  });

  it("rejects quotes from the wrong submission field", () => {
    const decisions = makeDecisions();

    decisions[0].supportingQuote =
      diagnosis.mitigation;

    expect(() =>
      validateDecisions(
        decisions,
        criteria,
        diagnosis,
      ),
    ).toThrow();
  });

  it("rejects excessively long quotes", () => {
    const decisions = makeDecisions();

    decisions[0].supportingQuote = "a".repeat(2001);

    expect(() =>
      validateDecisions(
        decisions,
        criteria,
        diagnosis,
      ),
    ).toThrow();
  });

  it("rejects quotes shorter than three characters", () => {
    const decisions = makeDecisions();

    decisions[0].supportingQuote = "a";

    expect(() =>
      validateDecisions(
        decisions,
        criteria,
        diagnosis,
      ),
    ).toThrow();
  });

  it("rejects nonempty quotes for unmet criteria", () => {
    const decisions = makeDecisions(false);

    decisions[0].supportingQuote = "Invalid quote";

    expect(() =>
      validateDecisions(
        decisions,
        criteria,
        diagnosis,
      ),
    ).toThrow();
  });

  it("rejects invalid decision types", () => {
    const decisions = makeDecisions();

    const invalid = [
      { ...decisions[0], met: "true" },
      ...decisions.slice(1),
    ];

    expect(() =>
      validateDecisions(
        invalid,
        criteria,
        diagnosis,
      ),
    ).toThrow();
  });

  it("normalizes case and whitespace in quotes", () => {
    const decisions = makeDecisions();

    decisions[0].supportingQuote =
      diagnosis.rootCause.toUpperCase()
        .replace(/\s+/g, "  ");

    expect(() =>
      validateDecisions(
        decisions,
        criteria,
        diagnosis,
      ),
    ).not.toThrow();
  });
});

describe("Deterministic scoring", () => {
  it("awards 100 points for a complete investigation", () => {
    const result = calculateGrade(
      criteria,
      makeDecisions(),
      ["metrics", "logs", "changes"],
      0,
    );

    expect(result.score).toBe(100);

    expect(result.breakdown).toEqual({
      rootCause: 40,
      evidence: 20,
      mitigation: 25,
      independence: 15,
    });
  });

  it("awards no technical points for unmet criteria", () => {
    const result = calculateGrade(
      criteria,
      makeDecisions(false),
      ["metrics", "logs", "changes"],
      0,
    );

    expect(result.score).toBe(35);
    expect(result.breakdown.rootCause).toBe(0);
    expect(result.breakdown.mitigation).toBe(0);
  });

  it("calculates partial credit from backend weights", () => {
    const decisions = makeDecisions(false);

    decisions[0].met = true;
    decisions[0].supportingQuote =
      diagnosis.rootCause;

    const result = calculateGrade(
      criteria,
      decisions,
      [],
      0,
    );

    expect(result.breakdown.rootCause).toBe(
      criteria[0].points,
    );

    expect(result.score).toBe(
      criteria[0].points + 15,
    );
  });

  it("does not count duplicate evidence", () => {
    const result = calculateGrade(
      criteria,
      makeDecisions(),
      ["metrics", "metrics", "metrics"],
      0,
    );

    expect(result.breakdown.evidence).toBe(7);
  });

  it("awards 13 evidence points for two categories", () => {
    const result = calculateGrade(
      criteria,
      makeDecisions(),
      ["metrics", "logs"],
      0,
    );

    expect(result.breakdown.evidence).toBe(13);
  });

  it.each([
    [0, 15],
    [1, 10],
    [2, 5],
    [3, 0],
    [10, 0],
    [-1, 15],
    [NaN, 15],
  ])(
    "calculates independence for %s hints",
    (hintsUsed, expected) => {
      const result = calculateGrade(
        criteria,
        makeDecisions(),
        [],
        hintsUsed,
      );

      expect(result.breakdown.independence).toBe(
        expected,
      );
    },
  );

  it("rejects missing criterion decisions", () => {
    expect(() =>
      calculateGrade(criteria, [], [], 0),
    ).toThrow();
  });

  it("generates improvement feedback for unmet criteria", () => {
    const result = calculateGrade(
      criteria,
      makeDecisions(false),
      [],
      0,
    );

    expect(result.feedback).toContain(
      "Areas for improvement",
    );

    expect(result.feedback).toContain(
      "No technical criteria were satisfied",
    );
  });
});