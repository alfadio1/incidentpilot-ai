import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  runInDurableObject,
  runDurableObjectAlarm,
  evictDurableObject,
} from "cloudflare:test";

import {
  exports as workerExports,
} from "cloudflare:workers";

import {
  IncidentSession,
  type SessionProgress,
} from "../../worker/session";

import {
  MAX_AI_ATTEMPTS,
  type WorkerEnv,
} from "../../worker/ai";

import {
  MAX_EVALUATION_ATTEMPTS,
} from "../../worker/evaluation";

import {
  SESSION_TTL_SECONDS,
} from "../../worker/security";

import {
  buildCriteria,
} from "../../worker/grading";

import {
  getScenario,
} from "../../worker/scenarios";

const { IncidentSession: sessions } =
  workerExports as unknown as {
    IncidentSession:
      DurableObjectNamespace<IncidentSession>;
  };

const SCENARIO_ID = "checkout-connection-leak";

const scenario = getScenario(SCENARIO_ID)!;

const diagnosis = {
  rootCause: scenario.rootCause,
  mitigation: scenario.recommendedAction,
};

async function createSession() {
  const session = sessions.getByName(
    crypto.randomUUID(),
  );

  const result = await session.start(SCENARIO_ID);

  expect(result.ok).toBe(true);

  return session;
}

// Replace only the AI dependency.
// Session logic and durable storage remain real.
async function withMockAi<R>(
  session: DurableObjectStub<IncidentSession>,
  response: unknown,
  callback: (
    instance: IncidentSession,
    run: ReturnType<typeof vi.fn>,
  ) => Promise<R>,
  shouldFail = false,
): Promise<R> {
  return runInDurableObject(
    session,
    async (instance) => {
      const target = instance as unknown as {
        env: WorkerEnv;
      };

      const originalEnv = target.env;

      const run = vi.fn();

      if (shouldFail) {
        run.mockRejectedValue(
          new Error("Simulated AI failure"),
        );
      } else {
        run.mockResolvedValue(response);
      }

      target.env = {
        ...originalEnv,
        AI: { run } as unknown as WorkerEnv["AI"],
      };

      try {
        return await callback(instance, run);
      } finally {
        target.env = originalEnv;
      }
    },
  );
}

// Produce a valid evaluator response using the
// scenario rubric and submitted diagnosis.
function evaluationResponse() {
  return {
    decisions: buildCriteria(scenario).map(
      (criterion) => ({
        id: criterion.id,
        met: true,
        supportingQuote:
          diagnosis[criterion.group],
      }),
    ),
  };
}

// Seed selected persisted fields to test boundaries
// without performing unnecessary AI operations.
async function updateProgress(
  session: DurableObjectStub<IncidentSession>,
  updates: Partial<SessionProgress>,
) {
  await runInDurableObject(
    session,
    async (_instance, state) => {
      const progress =
        await state.storage.get<SessionProgress>(
          "progress",
        );

      if (!progress) {
        throw new Error("Missing test session");
      }

      await state.storage.put("progress", {
        ...progress,
        ...updates,
      });
    },
  );
}

describe("Session lifecycle — AI mentor", () => {
  it("persists a successful chat interaction", async () => {
    const session = await createSession();

    await withMockAi(
      session,
      {
        response: "Inspect the database metrics.",
      },
      async (instance, run) => {
        const result = await instance.sendMessage(
          "Where should I investigate?",
        );

        expect(result).toMatchObject({
          ok: true,
          reply: {
            role: "assistant",
            content: "Inspect the database metrics.",
            createdAt: expect.any(String),
          },
        });

        expect(run).toHaveBeenCalledTimes(1);
      },
    );

    const progress = await session.getProgress();

    expect(progress?.aiAttempts).toBe(1);

    expect(progress?.messages).toMatchObject([
      {
        role: "user",
        content: "Where should I investigate?",
      },
      {
        role: "assistant",
        content: "Inspect the database metrics.",
      },
    ]);
  });

  it("includes previous conversation history", async () => {
    const session = await createSession();

    await withMockAi(
      session,
      {
        response: "Review the available evidence.",
      },
      async (instance, run) => {
        await instance.sendMessage(
          "Where should I begin?",
        );

        await instance.sendMessage(
          "What should I inspect next?",
        );

        expect(run).toHaveBeenCalledTimes(2);

        const request = run.mock.calls[1][1];

        expect(request.messages).toEqual(
          expect.arrayContaining([
            {
              role: "user",
              content: "Where should I begin?",
            },
            {
              role: "assistant",
              content: "Review the available evidence.",
            },
            {
              role: "user",
              content: "What should I inspect next?",
            },
          ]),
        );
      },
    );

    expect(
      await session.getProgress(),
    ).toMatchObject({
      aiAttempts: 2,
      messages: expect.any(Array),
    });

    expect(
      (await session.getProgress())?.messages,
    ).toHaveLength(4);
  });

  it("rejects chat after reaching the attempt limit", async () => {
    const session = await createSession();

    await updateProgress(session, {
      aiAttempts: MAX_AI_ATTEMPTS,
    });

    await withMockAi(
      session,
      { response: "Unexpected response" },
      async (instance, run) => {
        const result = await instance.sendMessage(
          "One more question",
        );

        expect(result).toMatchObject({
          ok: false,
          status: 429,
        });

        expect(run).not.toHaveBeenCalled();
      },
    );
  });

  it("handles AI failure without saving a partial conversation", async () => {
    const session = await createSession();

    await withMockAi(
      session,
      null,
      async (instance, run) => {
        const result = await instance.sendMessage(
          "Help me investigate",
        );

        expect(result).toMatchObject({
          ok: false,
          status: 503,
        });

        expect(run).toHaveBeenCalledTimes(1);
      },
      true,
    );

    expect(
      await session.getProgress(),
    ).toMatchObject({
      status: "active",
      aiAttempts: 1,
      messages: [],
    });
  });
});

describe("Session lifecycle — diagnosis", () => {
  it("completes an investigation and persists its result", async () => {
    const session = await createSession();

    await session.inspectEvidence("metrics");
    await session.inspectEvidence("logs");
    await session.inspectEvidence("changes");

    await withMockAi(
      session,
      evaluationResponse(),
      async (instance, run) => {
        const result =
          await instance.submitDiagnosis(diagnosis);

        expect(result).toMatchObject({
          ok: true,
          result: {
            score: 100,
          },
        });

        expect(run).toHaveBeenCalledTimes(1);
      },
    );

    expect(
      await session.getProgress(),
    ).toMatchObject({
      status: "completed",
      evaluationAttempts: 1,
      diagnosis,
      result: {
        score: 100,
      },
    });

    expect(
      await session.getResult(),
    ).toMatchObject({
      ok: true,
      result: {
        score: 100,
      },
    });
  });

  it("does not evaluate a completed diagnosis twice", async () => {
    const session = await createSession();

    await withMockAi(
      session,
      evaluationResponse(),
      async (instance, run) => {
        const first =
          await instance.submitDiagnosis(diagnosis);

        const second =
          await instance.submitDiagnosis(diagnosis);

        expect(first.ok).toBe(true);
        expect(second.ok).toBe(true);

        expect(run).toHaveBeenCalledTimes(1);
      },
    );

    expect(
      await session.getProgress(),
    ).toMatchObject({
      status: "completed",
      evaluationAttempts: 1,
    });
  });

  it("prevents investigation mutations after completion", async () => {
    const session = await createSession();

    await withMockAi(
      session,
      evaluationResponse(),
      async (instance, run) => {
        await instance.submitDiagnosis(diagnosis);

        expect(
          await instance.inspectEvidence("metrics"),
        ).toMatchObject({
          ok: false,
          status: 409,
        });

        expect(
          await instance.requestHint(),
        ).toMatchObject({
          ok: false,
          status: 409,
        });

        expect(
          await instance.sendMessage("Another question"),
        ).toMatchObject({
          ok: false,
          status: 409,
        });

        expect(run).toHaveBeenCalledTimes(1);
      },
    );
  });

  it("restores active status after evaluation failure", async () => {
    const session = await createSession();

    await withMockAi(
      session,
      null,
      async (instance, run) => {
        const result =
          await instance.submitDiagnosis(diagnosis);

        expect(result).toMatchObject({
          ok: false,
          status: 503,
        });

        expect(run).toHaveBeenCalledTimes(1);
      },
      true,
    );

    expect(
      await session.getProgress(),
    ).toMatchObject({
      status: "active",
      evaluationAttempts: 1,
      result: null,
    });
  });

  it("allows retrying a failed evaluation", async () => {
    const session = await createSession();

    await withMockAi(
      session,
      null,
      async (instance) => {
        const result =
          await instance.submitDiagnosis(diagnosis);

        expect(result.ok).toBe(false);
      },
      true,
    );

    await withMockAi(
      session,
      evaluationResponse(),
      async (instance) => {
        const result =
          await instance.submitDiagnosis(diagnosis);

        expect(result.ok).toBe(true);
      },
    );

    expect(
      await session.getProgress(),
    ).toMatchObject({
      status: "completed",
      evaluationAttempts: 2,
    });
  });

  it("rejects evaluation after reaching the attempt limit", async () => {
    const session = await createSession();

    await updateProgress(session, {
      evaluationAttempts: MAX_EVALUATION_ATTEMPTS,
    });

    await withMockAi(
      session,
      evaluationResponse(),
      async (instance, run) => {
        const result =
          await instance.submitDiagnosis(diagnosis);

        expect(result).toMatchObject({
          ok: false,
          status: 429,
        });

        expect(run).not.toHaveBeenCalled();
      },
    );
  });
});

describe("Session lifecycle — durable persistence", () => {
  it("preserves investigation state after instance eviction", async () => {
    const session = await createSession();

    await session.inspectEvidence("metrics");
    await session.requestHint();

    const before = await session.getProgress();

    await evictDurableObject(session);

    const after = await session.getProgress();

    expect(after).toEqual(before);
  });

  it("recovers an interrupted evaluation after eviction", async () => {
    const session = await createSession();

    await updateProgress(session, {
      status: "evaluating",
      evaluationAttempts: 1,
      diagnosis,
    });

    await evictDurableObject(session);

    expect(
      await session.getProgress(),
    ).toMatchObject({
      status: "active",
      evaluationAttempts: 1,
      result: null,
    });
  });
});

describe("Session lifecycle — expiration", () => {
  it("schedules expiration when an investigation starts", async () => {
    const session = await createSession();

    const alarm = await runInDurableObject(
      session,
      async (_instance, state) => {
        return state.storage.getAlarm();
      },
    );

    const progress = await session.getProgress();

    const expectedExpiration =
      Date.parse(progress!.startedAt) +
      SESSION_TTL_SECONDS * 1000;

    expect(alarm).toBe(expectedExpiration);
  });

  it("rejects expired investigations", async () => {
    const session = await createSession();

    await updateProgress(session, {
      startedAt: new Date(
        Date.now() -
        SESSION_TTL_SECONDS * 1000 -
        1000,
      ).toISOString(),
    });

    expect(
      await session.getProgress(),
    ).toBeNull();

    expect(
      await session.inspectEvidence("metrics"),
    ).toMatchObject({
      ok: false,
      status: 410,
    });

    expect(
      await session.requestHint(),
    ).toMatchObject({
      ok: false,
      status: 410,
    });
  });

  it("removes expired session data when the alarm runs", async () => {
    const session = await createSession();

    await updateProgress(session, {
      startedAt: new Date(
        Date.now() -
        SESSION_TTL_SECONDS * 1000 -
        1000,
      ).toISOString(),
    });

    const ran = await runDurableObjectAlarm(session);

    expect(ran).toBe(true);

    const stored = await runInDurableObject(
      session,
      async (_instance, state) => {
        return state.storage.get("progress");
      },
    );

    expect(stored).toBeUndefined();

    expect(
      await session.getProgress(),
    ).toBeNull();
  });

  it("preserves unexpired sessions when an alarm runs early", async () => {
    const session = await createSession();

    const before = await session.getProgress();

    expect(
      await runDurableObjectAlarm(session),
    ).toBe(true);

    expect(
      await session.getProgress(),
    ).toEqual(before);

    const nextAlarm = await runInDurableObject(
      session,
      async (_instance, state) => {
        return state.storage.getAlarm();
      },
    );

    expect(nextAlarm).not.toBeNull();
  });
});