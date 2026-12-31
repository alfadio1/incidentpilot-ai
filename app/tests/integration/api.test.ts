import { describe, expect, it } from "vitest";

import { SELF } from "cloudflare:test";

import { exports as workerExports } from "cloudflare:workers";

import { IncidentSession } from "../../worker/session";

import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signIdentity,
} from "../../worker/security";

const { IncidentSession: sessions } =
  workerExports as unknown as {
    IncidentSession:
      DurableObjectNamespace<IncidentSession>;
  };

const BASE_URL = "https://incidentpilot.example";

const SECRET =
  "incidentpilot-test-secret-not-for-production";

const SCENARIO_ID = "checkout-connection-leak";

// Send requests through the actual Worker entrypoint.
function api(
  path: string,
  options: RequestInit = {},
) {
  const headers = new Headers(options.headers);

  if (options.method === "POST") {
    if (!headers.has("Origin")) {
      headers.set("Origin", BASE_URL);
    }

    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  }

  return SELF.fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });
}

// Initialize a real Durable Object and issue a signed
// test cookie without contacting Turnstile.
async function authenticatedSession() {
  const id = crypto.randomUUID();

  const session = sessions.getByName(id);

  const result = await session.start(SCENARIO_ID);

  expect(result.ok).toBe(true);

  const token = await signIdentity(
    id,
    SESSION_COOKIE,
    SECRET,
    SESSION_TTL_SECONDS,
  );

  return {
    session,
    cookie: `${SESSION_COOKIE}=${token}`,
  };
}

describe("API — public endpoints", () => {
  it("returns the application health status", async () => {
    const response = await api("/api/health");

    expect(response.status).toBe(200);

    expect(await response.json()).toEqual({
      status: "ok",
      service: "incidentpilot-ai",
    });
  });

  it("returns the public scenario catalog", async () => {
    const response = await api("/api/scenarios");

    expect(response.status).toBe(200);

    const body = await response.json() as {
      scenarios: Record<string, unknown>[];
    };

    expect(body.scenarios).toHaveLength(3);

    for (const scenario of body.scenarios) {
      expect(scenario).not.toHaveProperty("rootCause");
      expect(scenario).not.toHaveProperty("recommendedAction");
      expect(scenario).not.toHaveProperty("evaluationRubric");
      expect(scenario).not.toHaveProperty("evidence");
    }
  });

  it("returns appropriate API security headers", async () => {
    const response = await api("/api/health");

    expect(
      response.headers.get("Cache-Control"),
    ).toBe("no-store");

    expect(
      response.headers.get("X-Content-Type-Options"),
    ).toBe("nosniff");

    expect(
      response.headers.get("X-Frame-Options"),
    ).toBe("DENY");

    expect(
      response.headers.get("Referrer-Policy"),
    ).toBe("no-referrer");
  });

  it("returns not found for unknown API routes", async () => {
    const response = await api("/api/unknown");

    expect(response.status).toBe(404);
  });
});

describe("API — authorization", () => {
  it.each([
    "/api/sessions/current",
    "/api/sessions/evidence",
    "/api/sessions/results",
  ])("protects GET %s", async (path) => {
    const response = await api(path);

    expect(response.status).toBe(401);
  });

  it.each([
    "/api/sessions/evidence",
    "/api/sessions/hints",
    "/api/sessions/messages",
    "/api/sessions/diagnosis",
  ])("protects POST %s", async (path) => {
    const response = await api(path, {
      method: "POST",
      body: "{}",
    });

    expect(response.status).toBe(401);
  });

  it("rejects tampered session cookies", async () => {
    const response = await api(
      "/api/sessions/current",
      {
        headers: {
          Cookie: `${SESSION_COOKIE}=invalid-token`,
        },
      },
    );

    expect(response.status).toBe(401);
  });

  it("rejects cross-origin mutations", async () => {
    const response = await api("/api/sessions", {
      method: "POST",
      headers: {
        Origin: "https://untrusted.example",
      },
      body: JSON.stringify({
        scenarioId: SCENARIO_ID,
      }),
    });

    expect(response.status).toBe(403);
  });

  it("rejects mutations without an Origin header", async () => {
    const response = await SELF.fetch(
      `${BASE_URL}/api/sessions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: "{}",
      },
    );

    expect(response.status).toBe(403);
  });
});

describe("API — session creation validation", () => {
  it("rejects a missing scenario ID", async () => {
    const response = await api("/api/sessions", {
      method: "POST",
      body: "{}",
    });

    expect(response.status).toBe(400);
  });

  it("rejects an unknown scenario", async () => {
    const response = await api("/api/sessions", {
      method: "POST",
      body: JSON.stringify({
        scenarioId: "unknown",
      }),
    });

    expect(response.status).toBe(404);
  });

  it("rejects missing Turnstile verification", async () => {
    const response = await api("/api/sessions", {
      method: "POST",
      body: JSON.stringify({
        scenarioId: SCENARIO_ID,
      }),
    });

    expect(response.status).toBe(400);
  });

  it("rejects malformed JSON", async () => {
    const response = await api("/api/sessions", {
      method: "POST",
      body: "{invalid",
    });

    expect(response.status).toBe(400);
  });

  it("rejects oversized request bodies", async () => {
    const response = await api("/api/sessions", {
      method: "POST",
      body: JSON.stringify({
        scenarioId: "a".repeat(33000),
      }),
    });

    expect(response.status).toBe(413);
  });

  it("rejects unsupported request content types", async () => {
    const response = await api("/api/sessions", {
      method: "POST",
      headers: {
        "Content-Type": "text/plain",
      },
      body: "invalid",
    });

    expect(response.status).toBe(415);
  });
});

describe("API — authenticated investigations", () => {
  it("restores an existing investigation", async () => {
    const { cookie } = await authenticatedSession();

    const response = await api(
      "/api/sessions/current",
      {
        headers: { Cookie: cookie },
      },
    );

    expect(response.status).toBe(200);

    expect(await response.json()).toMatchObject({
      progress: {
        scenarioId: SCENARIO_ID,
        status: "active",
      },
    });
  });

  it("reveals evidence and restores it later", async () => {
    const { cookie } = await authenticatedSession();

    const revealed = await api(
      "/api/sessions/evidence",
      {
        method: "POST",
        headers: { Cookie: cookie },
        body: JSON.stringify({
          category: "metrics",
        }),
      },
    );

    expect(revealed.status).toBe(200);

    const restored = await api(
      "/api/sessions/evidence",
      {
        headers: { Cookie: cookie },
      },
    );

    expect(restored.status).toBe(200);

    expect(await restored.json()).toMatchObject({
      evidence: {
        metrics: expect.any(Array),
      },
      progress: {
        inspected: ["metrics"],
      },
    });
  });

  it("reveals and persists hints", async () => {
    const { cookie } = await authenticatedSession();

    const response = await api(
      "/api/sessions/hints",
      {
        method: "POST",
        headers: { Cookie: cookie },
      },
    );

    expect(response.status).toBe(200);

    const restored = await api(
      "/api/sessions/evidence",
      {
        headers: { Cookie: cookie },
      },
    );

    expect(await restored.json()).toMatchObject({
      hints: [expect.any(String)],
      progress: {
        hintsUsed: 1,
      },
    });
  });

  it("rejects invalid evidence categories", async () => {
    const { cookie } = await authenticatedSession();

    const response = await api(
      "/api/sessions/evidence",
      {
        method: "POST",
        headers: { Cookie: cookie },
        body: JSON.stringify({
          category: "invalid",
        }),
      },
    );

    expect(response.status).toBe(400);
  });

  it("rejects empty chat messages", async () => {
    const { cookie } = await authenticatedSession();

    const response = await api(
      "/api/sessions/messages",
      {
        method: "POST",
        headers: { Cookie: cookie },
        body: JSON.stringify({
          message: "",
        }),
      },
    );

    expect(response.status).toBe(400);
  });

  it("rejects invalid diagnosis submissions", async () => {
    const { cookie } = await authenticatedSession();

    const response = await api(
      "/api/sessions/diagnosis",
      {
        method: "POST",
        headers: { Cookie: cookie },
        body: JSON.stringify({
          rootCause: "",
          mitigation: "",
        }),
      },
    );

    expect(response.status).toBe(400);
  });

  it("prevents access to unfinished results", async () => {
    const { cookie } = await authenticatedSession();

    const response = await api(
      "/api/sessions/results",
      {
        headers: { Cookie: cookie },
      },
    );

    expect(response.status).toBe(409);
  });

  it("resumes an active investigation without another challenge", async () => {
    const { cookie } = await authenticatedSession();

    const response = await api("/api/sessions", {
      method: "POST",
      headers: { Cookie: cookie },
      body: JSON.stringify({
        scenarioId: SCENARIO_ID,
      }),
    });

    expect(response.status).toBe(200);
  });

  it("prevents replacing an active investigation", async () => {
    const { cookie } = await authenticatedSession();

    const response = await api("/api/sessions", {
      method: "POST",
      headers: { Cookie: cookie },
      body: JSON.stringify({
        scenarioId: "gateway-retry-cascade",
      }),
    });

    expect(response.status).toBe(409);
  });
});