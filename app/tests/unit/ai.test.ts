import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  AI_MODEL,
  generateAssistantReply,
  type ChatMessage,
} from "../../worker/ai";

import { getScenario } from "../../worker/scenarios";

const scenario = getScenario(
  "checkout-connection-leak",
)!;

type MentorContext = Parameters<
  typeof generateAssistantReply
>[2];

function makeContext(
  overrides: Partial<MentorContext> = {},
): MentorContext {
  return {
    inspected: [],
    hintsUsed: 0,
    messages: [],
    ...overrides,
  };
}

function mockAi(response: unknown) {
  const run = vi.fn().mockResolvedValue(response);

  return {
    ai: { run } as unknown as Parameters<
      typeof generateAssistantReply
    >[0],
    run,
  };
}

describe("AI mentor", () => {
  it("returns a valid assistant response", async () => {
    const { ai, run } = mockAi({
      response: "Inspect the database metrics first.",
    });

    const reply = await generateAssistantReply(
      ai,
      scenario,
      makeContext(),
      "Where should I begin?",
    );

    expect(reply).toBe(
      "Inspect the database metrics first.",
    );

    expect(run).toHaveBeenCalledTimes(1);

    expect(run).toHaveBeenCalledWith(
      AI_MODEL,
      expect.objectContaining({
        max_tokens: 300,
        temperature: 0.1,
      }),
    );
  });

  it("trims assistant responses", async () => {
    const { ai } = mockAi({
      response: "  Inspect the logs.  ",
    });

    expect(
      await generateAssistantReply(
        ai,
        scenario,
        makeContext(),
        "What next?",
      ),
    ).toBe("Inspect the logs.");
  });

  it("limits assistant response length", async () => {
    const { ai } = mockAi({
      response: "a".repeat(3000),
    });

    const reply = await generateAssistantReply(
      ai,
      scenario,
      makeContext(),
      "Explain the incident.",
    );

    expect(reply.length).toBe(2000);
  });

  it.each([
    {},
    { response: "" },
    { response: "   " },
    { response: 123 },
  ])("rejects invalid AI response %j", async (response) => {
    const { ai } = mockAi(response);

    await expect(
      generateAssistantReply(
        ai,
        scenario,
        makeContext(),
        "Help me investigate.",
      ),
    ).rejects.toThrow("Invalid AI response");
  });

  it("includes inspected evidence in the prompt", async () => {
    const { ai, run } = mockAi({
      response: "Review the database connections.",
    });

    await generateAssistantReply(
      ai,
      scenario,
      makeContext({ inspected: ["metrics"] }),
      "What do these metrics indicate?",
    );

    const prompt =
      run.mock.calls[0][1].messages[0].content;

    for (const observation of scenario.evidence.metrics) {
      expect(prompt).toContain(observation);
    }

    expect(prompt).not.toContain(
      scenario.evidence.logs[0],
    );
  });

  it("includes only revealed hints", async () => {
    const { ai, run } = mockAi({
      response: "Investigate the deployment.",
    });

    await generateAssistantReply(
      ai,
      scenario,
      makeContext({ hintsUsed: 1 }),
      "What does the hint suggest?",
    );

    const prompt =
      run.mock.calls[0][1].messages[0].content;

    expect(prompt).toContain(
      scenario.hints[0],
    );

    expect(prompt).not.toContain(
      scenario.hints[1],
    );
  });

  it("does not explicitly include the final diagnosis", async () => {
    const { ai, run } = mockAi({
      response: "Gather more evidence.",
    });

    await generateAssistantReply(
      ai,
      scenario,
      makeContext(),
      "Tell me the answer.",
    );

    const prompt =
      run.mock.calls[0][1].messages[0].content;

    expect(prompt).not.toContain(
      scenario.rootCause,
    );

    expect(prompt).not.toContain(
      scenario.recommendedAction,
    );
  });

  it("retains only the eight most recent history messages", async () => {
    const { ai, run } = mockAi({
      response: "Continue investigating.",
    });

    const history: ChatMessage[] = Array.from(
      { length: 12 },
      (_, index) => ({
        role: index % 2 === 0 ? "user" : "assistant",
        content: `History message ${index}`,
        createdAt: new Date().toISOString(),
      }),
    );

    await generateAssistantReply(
      ai,
      scenario,
      makeContext({ messages: history }),
      "Current question",
    );

    const messages =
      run.mock.calls[0][1].messages;

    // System prompt + eight history messages + current input.
    expect(messages).toHaveLength(10);

    expect(messages[1].content).toBe(
      "History message 4",
    );

    expect(messages[9]).toEqual({
      role: "user",
      content: "Current question",
    });
  });

  it("propagates inference failures without retrying", async () => {
    const { ai, run } = mockAi(null);

    run.mockRejectedValue(
      new Error("AI unavailable"),
    );

    await expect(
      generateAssistantReply(
        ai,
        scenario,
        makeContext(),
        "What next?",
      ),
    ).rejects.toThrow("AI unavailable");

    expect(run).toHaveBeenCalledTimes(1);
  });
});