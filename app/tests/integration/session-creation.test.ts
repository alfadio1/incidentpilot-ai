import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  createExecutionContext,
} from "cloudflare:test";

import {
  env,
  exports as workerExports,
} from "cloudflare:workers";

import worker from "../../worker/index";

import {
  SESSION_COOKIE,
  BROWSER_COOKIE,
} from "../../worker/security";

import type {
  WorkerEnv,
} from "../../worker/ai";

const BASE_URL = "http://localhost:5173";

const SCENARIO_ID = "checkout-connection-leak";

const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Execute the real Worker handler in the test context.
// Preserve access to the actual Durable Object namespaces.
async function request(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const context = createExecutionContext();

  const ctx = {
    waitUntil: context.waitUntil.bind(context),
    passThroughOnException:
      context.passThroughOnException.bind(context),
    exports: workerExports,
  } as unknown as ExecutionContext;

  return worker.fetch(
    new Request(`${BASE_URL}${path}`, init),
    env as unknown as WorkerEnv,
    ctx,
  );
}

// Intercept only Turnstile verification.
// Create a fresh Response for every request.
function mockTurnstile(success = true) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL) => {
      const url =
        input instanceof Request
          ? input.url
          : String(input);

      if (url !== SITEVERIFY_URL) {
        throw new Error(
          `Unexpected outbound request: ${url}`,
        );
      }

      return new Response(
        JSON.stringify({
          success,
          hostname: "localhost",
          action: "start_investigation",
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
          },
        },
      );
    },
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

// Start an investigation through the real API handler.
async function startInvestigation(
  token: string,
  cookie?: string,
) {
  const headers = new Headers({
    Origin: BASE_URL,
    "Content-Type": "application/json",
  });

  if (cookie) {
    headers.set("Cookie", cookie);
  }

  const response = await request(
    "/api/sessions",
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        scenarioId: SCENARIO_ID,
        turnstileToken: token,
      }),
    },
  );

  // Retain useful diagnostics if a request fails.
  if (response.status >= 400) {
    console.log(
      "Session creation response:",
      response.status,
      await response.clone().text(),
    );
  }

  return response;
}

// Extract cookie values without their attributes.
function extractCookies(response: Response) {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("API — successful session creation", () => {
  it("creates an investigation after successful verification", async () => {
    const fetchMock = mockTurnstile();

    const response = await startInvestigation(
      "synthetic-valid-token",
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);

    expect(response.status).toBe(201);

    expect(await response.json()).toMatchObject({
      progress: {
        scenarioId: SCENARIO_ID,
        status: "active",
        inspected: [],
        hintsUsed: 0,
        messages: [],
      },
    });
  });

  it("issues signed session and browser cookies", async () => {
    mockTurnstile();

    const response = await startInvestigation(
      "synthetic-valid-token",
    );

    expect(response.status).toBe(201);

    const cookies =
      response.headers.getSetCookie();

    const sessionCookie = cookies.find(
      (cookie) =>
        cookie.startsWith(`${SESSION_COOKIE}=`),
    );

    const browserCookie = cookies.find(
      (cookie) =>
        cookie.startsWith(`${BROWSER_COOKIE}=`),
    );

    expect(sessionCookie).toBeDefined();
    expect(browserCookie).toBeDefined();

    for (const cookie of [
      sessionCookie!,
      browserCookie!,
    ]) {
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=Strict");
      expect(cookie).toContain("Path=/");
    }

    expect(sessionCookie).toContain(
      "Max-Age=86400",
    );

    expect(browserCookie).toContain(
      "Max-Age=2592000",
    );
  });

  it("restores a newly created investigation using its cookie", async () => {
    mockTurnstile();

    const created = await startInvestigation(
      "synthetic-valid-token",
    );

    expect(created.status).toBe(201);

    const cookie = extractCookies(created);

    const restored = await request(
      "/api/sessions/current",
      {
        headers: {
          Cookie: cookie,
        },
      },
    );

    expect(restored.status).toBe(200);

    expect(await restored.json()).toMatchObject({
      progress: {
        scenarioId: SCENARIO_ID,
        status: "active",
      },
    });
  });

  it("does not create a duplicate active investigation", async () => {
    const fetchMock = mockTurnstile();

    const first = await startInvestigation(
      "synthetic-valid-token",
    );

    expect(first.status).toBe(201);

    const cookie = extractCookies(first);

    const second = await startInvestigation(
      "unused-token",
      cookie,
    );

    expect(second.status).toBe(200);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects unsuccessful Turnstile verification", async () => {
    const fetchMock = mockTurnstile(false);

    const response = await startInvestigation(
      "synthetic-invalid-token",
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);

    expect(response.status).toBe(403);

    expect(
      response.headers.getSetCookie(),
    ).toHaveLength(0);
  });
});