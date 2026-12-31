import { describe, expect, it } from "vitest";
import { exports as workerExports } from "cloudflare:workers";

import { IncidentSession } from "../../worker/session";
import { getScenario } from "../../worker/scenarios";

const { IncidentSession: sessions } =
  workerExports as unknown as {
    IncidentSession:
      DurableObjectNamespace<IncidentSession>;
  };

const SCENARIO_ID = "checkout-connection-leak";

function createSession() {
  const id = crypto.randomUUID();

  return {
    id,
    session: sessions.getByName(id),
  };
}

async function startSession() {
  const created = createSession();

  const result = await created.session.start(
    SCENARIO_ID,
  );

  expect(result.ok).toBe(true);

  return created;
}

describe("Incident session — lifecycle", () => {
  it("initializes an investigation", async () => {
    const { session } = await startSession();

    const progress = await session.getProgress();

    expect(progress).toMatchObject({
      scenarioId: SCENARIO_ID,
      status: "active",
      inspected: [],
      hintsUsed: 0,
      messages: [],
      aiAttempts: 0,
      evaluationAttempts: 0,
      diagnosis: null,
      result: null,
    });

    expect(progress?.startedAt).toBeTruthy();
  });

  it("rejects unknown scenarios", async () => {
    const { session } = createSession();

    const result = await session.start(
      "unknown-scenario",
    );

    expect(result).toMatchObject({
      ok: false,
      status: 404,
    });
  });

  it("returns no progress before initialization", async () => {
    const { session } = createSession();

    expect(
      await session.getProgress(),
    ).toBeNull();
  });

  it("resumes an existing investigation", async () => {
    const { session } = await startSession();

    await session.inspectEvidence("metrics");

    const before = await session.getProgress();

    const result = await session.start(SCENARIO_ID);

    expect(result).toMatchObject({
      ok: true,
      progress: before,
    });
  });

  it("prevents switching an active session to another scenario", async () => {
    const { session } = await startSession();

    const result = await session.start(
      "gateway-retry-cascade",
    );

    expect(result).toMatchObject({
      ok: false,
      status: 409,
    });
  });

  it("persists progress across Durable Object stub lookups", async () => {
    const { id, session } = await startSession();

    await session.inspectEvidence("metrics");
    await session.requestHint();

    const restored = sessions.getByName(id);

    const progress = await restored.getProgress();

    expect(progress).toMatchObject({
      inspected: ["metrics"],
      hintsUsed: 1,
    });
  });

  it("isolates progress between investigations", async () => {
    const first = await startSession();
    const second = await startSession();

    await first.session.inspectEvidence("metrics");

    expect(
      await first.session.getProgress(),
    ).toMatchObject({
      inspected: ["metrics"],
    });

    expect(
      await second.session.getProgress(),
    ).toMatchObject({
      inspected: [],
    });
  });
});

describe("Incident session — evidence", () => {
  it("returns the requested evidence", async () => {
    const { session } = await startSession();

    const result = await session.inspectEvidence(
      "metrics",
    );

    const scenario = getScenario(SCENARIO_ID)!;

    expect(result).toMatchObject({
      ok: true,
      category: "metrics",
      evidence: scenario.evidence.metrics,
    });
  });

  it("records all three inspected categories", async () => {
    const { session } = await startSession();

    await session.inspectEvidence("metrics");
    await session.inspectEvidence("logs");
    await session.inspectEvidence("changes");

    expect(
      await session.getProgress(),
    ).toMatchObject({
      inspected: ["metrics", "logs", "changes"],
    });
  });

  it("does not record duplicate evidence", async () => {
    const { session } = await startSession();

    await session.inspectEvidence("metrics");
    await session.inspectEvidence("metrics");

    expect(
      await session.getProgress(),
    ).toMatchObject({
      inspected: ["metrics"],
    });
  });

  it("handles concurrent evidence requests", async () => {
    const { session } = await startSession();

    await Promise.all([
      session.inspectEvidence("metrics"),
      session.inspectEvidence("logs"),
      session.inspectEvidence("metrics"),
      session.inspectEvidence("changes"),
    ]);

    const progress = await session.getProgress();

    expect(progress?.inspected).toHaveLength(3);

    expect(progress?.inspected).toEqual(
      expect.arrayContaining([
        "metrics",
        "logs",
        "changes",
      ]),
    );
  });

  it("rejects invalid evidence categories", async () => {
    const { session } = await startSession();

    const result = await session.inspectEvidence(
      "invalid" as never,
    );

    expect(result).toMatchObject({
      ok: false,
      status: 400,
    });
  });

  it("rejects evidence requests before initialization", async () => {
    const { session } = createSession();

    const result = await session.inspectEvidence(
      "metrics",
    );

    expect(result).toMatchObject({
      ok: false,
      status: 404,
    });
  });
});

describe("Incident session — hints", () => {
  it("reveals hints in the correct order", async () => {
    const { session } = await startSession();

    const scenario = getScenario(SCENARIO_ID)!;

    const first = await session.requestHint();
    const second = await session.requestHint();

    expect(first).toMatchObject({
      ok: true,
      hint: scenario.hints[0],
      hintsRemaining: 1,
    });

    expect(second).toMatchObject({
      ok: true,
      hint: scenario.hints[1],
      hintsRemaining: 0,
    });
  });

  it("prevents exceeding the hint allowance", async () => {
    const { session } = await startSession();

    await session.requestHint();
    await session.requestHint();

    const denied = await session.requestHint();

    expect(denied.ok).toBe(false);

    expect(
      await session.getProgress(),
    ).toMatchObject({
      hintsUsed: 2,
    });
  });

  it("rejects hints before initialization", async () => {
    const { session } = createSession();

    expect(
      await session.requestHint(),
    ).toMatchObject({
      ok: false,
      status: 404,
    });
  });
});

describe("Incident session — input validation", () => {
  it.each([
    "",
    "   ",
    "a".repeat(1001),
  ])("rejects invalid chat input", async (message) => {
    const { session } = await startSession();

    const result = await session.sendMessage(message);

    expect(result).toMatchObject({
      ok: false,
      status: 400,
    });

    expect(
      await session.getProgress(),
    ).toMatchObject({
      aiAttempts: 0,
      messages: [],
    });
  });

  it("rejects an incomplete diagnosis", async () => {
    const { session } = await startSession();

    const result = await session.submitDiagnosis({
      rootCause: "",
      mitigation: "",
    });

    expect(result).toMatchObject({
      ok: false,
      status: 400,
    });

    expect(
      await session.getProgress(),
    ).toMatchObject({
      status: "active",
      evaluationAttempts: 0,
    });
  });

  it("prevents accessing results before completion", async () => {
    const { session } = await startSession();

    expect(
      await session.getResult(),
    ).toMatchObject({
      ok: false,
      status: 409,
    });
  });

  it("returns not found for an uninitialized result", async () => {
    const { session } = createSession();

    expect(
      await session.getResult(),
    ).toMatchObject({
      ok: false,
      status: 404,
    });
  });
});