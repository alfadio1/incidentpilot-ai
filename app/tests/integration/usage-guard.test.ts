import { describe, expect, it } from "vitest";
import { exports as workerExports } from "cloudflare:workers";

import {
  UsageGuard,
  DAILY_AI_BUDGET,
  CHAT_RESERVATION,
  EVALUATION_RESERVATION,
  MAX_DAILY_BROWSER_SESSIONS,
  MAX_DAILY_IP_SESSIONS,
} from "../../worker/usage-guard";

const { UsageGuard: guards } =
  workerExports as unknown as {
    UsageGuard: DurableObjectNamespace<UsageGuard>;
  };

// Each test receives an independent Durable Object.
function createGuard() {
  return guards.getByName(crypto.randomUUID());
}

describe("Usage guard — AI budget", () => {
  it("reserves budget for a chat operation", async () => {
    const guard = createGuard();

    const result = await guard.reserveAi("chat");

    expect(result).toEqual({
      allowed: true,
      remaining: DAILY_AI_BUDGET - CHAT_RESERVATION,
    });
  });

  it("reserves budget for an evaluation", async () => {
    const guard = createGuard();

    const result = await guard.reserveAi("evaluation");

    expect(result).toEqual({
      allowed: true,
      remaining:
        DAILY_AI_BUDGET - EVALUATION_RESERVATION,
    });
  });

  it("shares the budget across operation types", async () => {
    const guard = createGuard();

    await guard.reserveAi("chat");

    const result = await guard.reserveAi("evaluation");

    expect(result).toEqual({
      allowed: true,
      remaining:
        DAILY_AI_BUDGET -
        CHAT_RESERVATION -
        EVALUATION_RESERVATION,
    });
  });

  it("rejects requests after budget exhaustion", async () => {
    const guard = createGuard();

    const capacity = Math.floor(
      DAILY_AI_BUDGET / CHAT_RESERVATION,
    );

    for (let i = 0; i < capacity; i++) {
      const result = await guard.reserveAi("chat");

      expect(result.allowed).toBe(true);
    }

    const denied = await guard.reserveAi("chat");

    expect(denied).toMatchObject({
      allowed: false,
      retryAfter: expect.any(Number),
      error: expect.any(String),
    });
  });

  it("prevents concurrent requests from overspending", async () => {
    const guard = createGuard();

    const capacity = Math.floor(
      DAILY_AI_BUDGET / CHAT_RESERVATION,
    );

    const results = await Promise.all(
      Array.from(
        { length: capacity + 10 },
        () => guard.reserveAi("chat"),
      ),
    );

    const allowed = results.filter(
      (result) => result.allowed,
    );

    const denied = results.filter(
      (result) => !result.allowed,
    );

    expect(allowed).toHaveLength(capacity);
    expect(denied).toHaveLength(10);
  });

  // it("rejects unsupported AI operations", async () => {
  //   const guard = createGuard();

  //   await expect(
  //     guard.reserveAi("invalid" as never),
  //   ).rejects.toThrow();
  // });
});

describe("Usage guard — investigation limits", () => {
  it("enforces five investigations per browser", async () => {
    const guard = createGuard();

    expect(MAX_DAILY_BROWSER_SESSIONS).toBe(5);

    for (let i = 0; i < 5; i++) {
      const result = await guard.reserveSession(
        "browser-one",
        "ip-one",
      );

      expect(result.allowed).toBe(true);
    }

    const denied = await guard.reserveSession(
      "browser-one",
      "ip-one",
    );

    expect(denied).toMatchObject({
      allowed: false,
      retryAfter: expect.any(Number),
    });
  });

  it("enforces the IP limit across browsers", async () => {
    const guard = createGuard();

    for (let i = 0; i < MAX_DAILY_IP_SESSIONS; i++) {
      const result = await guard.reserveSession(
        `browser-${i}`,
        "shared-ip",
      );

      expect(result.allowed).toBe(true);
    }

    const denied = await guard.reserveSession(
      "another-browser",
      "shared-ip",
    );

    expect(denied.allowed).toBe(false);
  });

  it("keeps different browser identities independent", async () => {
    const guard = createGuard();

    for (let i = 0; i < 5; i++) {
      await guard.reserveSession(
        "browser-one",
        "ip-one",
      );
    }

    const result = await guard.reserveSession(
      "browser-two",
      "ip-two",
    );

    expect(result.allowed).toBe(true);
  });

  it("enforces the global daily investigation limit", async () => {
    const guard = createGuard();

    for (let i = 0; i < 100; i++) {
      const result = await guard.reserveSession(
        `browser-${i}`,
        `ip-${i}`,
      );

      expect(result.allowed).toBe(true);
    }

    const denied = await guard.reserveSession(
      "extra-browser",
      "extra-ip",
    );

    expect(denied.allowed).toBe(false);
  });

  it("prevents concurrent browser limit bypasses", async () => {
    const guard = createGuard();

    const results = await Promise.all(
      Array.from(
        { length: 10 },
        () =>
          guard.reserveSession(
            "same-browser",
            "same-ip",
          ),
      ),
    );

    expect(
      results.filter((result) => result.allowed),
    ).toHaveLength(5);
  });
});

describe("Usage guard — request throttling", () => {
  it("enforces the investigation start burst limit", async () => {
    const guard = createGuard();

    const results = await Promise.all(
      Array.from(
        { length: 7 },
        () => guard.allowRequest("ip-one", "start"),
      ),
    );

    expect(
      results.filter((result) => result.allowed),
    ).toHaveLength(6);
  });

  it("enforces the API request burst limit", async () => {
    const guard = createGuard();

    const results = await Promise.all(
      Array.from(
        { length: 61 },
        () => guard.allowRequest("ip-one", "api"),
      ),
    );

    expect(
      results.filter((result) => result.allowed),
    ).toHaveLength(60);
  });

  it("keeps API and start request counters separate", async () => {
    const guard = createGuard();

    for (let i = 0; i < 6; i++) {
      await guard.allowRequest("ip-one", "start");
    }

    const result = await guard.allowRequest(
      "ip-one",
      "api",
    );

    expect(result.allowed).toBe(true);
  });

  it("isolates request counters by IP identity", async () => {
    const guard = createGuard();

    for (let i = 0; i < 6; i++) {
      await guard.allowRequest("ip-one", "start");
    }

    const result = await guard.allowRequest(
      "ip-two",
      "start",
    );

    expect(result.allowed).toBe(true);
  });
});