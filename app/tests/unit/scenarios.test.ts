import { describe, expect, it } from "vitest";

import {
  getScenario,
  getPublicScenarios,
  isEvidenceCategory,
} from "../../worker/scenarios";

describe("Scenario registry", () => {
  const scenarioIds = [
    "checkout-connection-leak",
    "gateway-retry-cascade",
    "auth-signing-key-mismatch",
  ];

  it("exposes all three public scenarios", () => {
    const scenarios = getPublicScenarios();

    expect(scenarios).toHaveLength(3);

    expect(
      scenarios.map((scenario) => scenario.id),
    ).toEqual(expect.arrayContaining(scenarioIds));
  });

  it("assigns a unique ID to every scenario", () => {
    const scenarios = getPublicScenarios();

    const ids = scenarios.map(
      (scenario) => scenario.id,
    );

    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(scenarioIds)(
    "resolves scenario %s",
    (id) => {
      const scenario = getScenario(id);

      expect(scenario).toBeDefined();
      expect(scenario?.id).toBe(id);
    },
  );

  it("rejects an unknown scenario", () => {
    expect(
      getScenario("unknown-incident"),
    ).toBeFalsy();
  });

  it.each(scenarioIds)(
    "provides complete investigation data for %s",
    (id) => {
      const scenario = getScenario(id)!;

      expect(scenario.title).toBeTruthy();
      expect(scenario.alert).toBeTruthy();
      expect(scenario.description).toBeTruthy();

      expect(
        scenario.evidence.metrics.length,
      ).toBeGreaterThan(0);

      expect(
        scenario.evidence.logs.length,
      ).toBeGreaterThan(0);

      expect(
        scenario.evidence.changes.length,
      ).toBeGreaterThan(0);

      expect(scenario.hints).toHaveLength(2);
      expect(scenario.rootCause).toBeTruthy();
      expect(scenario.recommendedAction).toBeTruthy();
    },
  );

  it("does not expose hidden investigation answers", () => {
    const scenarios = getPublicScenarios();

    for (const scenario of scenarios) {
      expect(scenario).not.toHaveProperty("rootCause");
      expect(scenario).not.toHaveProperty("recommendedAction");
      expect(scenario).not.toHaveProperty("evaluationRubric");
      expect(scenario).not.toHaveProperty("technicalGuidance");
      expect(scenario).not.toHaveProperty("evidence");
      expect(scenario).not.toHaveProperty("hints");
    }
  });
});

describe("Evidence category validation", () => {
  it.each(["metrics", "logs", "changes"])(
    "accepts %s",
    (category) => {
      expect(isEvidenceCategory(category)).toBe(true);
    },
  );

  it.each([
    "",
    "database",
    "METRICS",
    null,
    undefined,
    123,
    {},
  ])("rejects invalid category %j", (category) => {
    expect(isEvidenceCategory(category)).toBe(false);
  });
});