import {
  getScenario,
  getPublicScenarios,
  isEvidenceCategory,
} from "./scenarios";

import {
  MAX_MESSAGE_LENGTH,
  type WorkerEnv,
} from "./ai";

import {
  isDiagnosisSubmission,
} from "./evaluation";

import {
  IncidentSession,
} from "./session";

import {
  UsageGuard,
  type GuardResult,
} from "./usage-guard";

import {
  SecurityError,
  SESSION_COOKIE,
  BROWSER_COOKIE,
  SESSION_TTL_SECONDS,
  BROWSER_TTL_SECONDS,
  readCookie,
  createCookie,
  signIdentity,
  verifyIdentity,
  validateOrigin,
  readBoundedJson,
  verifyTurnstile,
  hashRateLimitIdentity,
} from "./security";

export {
  IncidentSession,
  UsageGuard,
};

interface WorkerExports {
  IncidentSession:
    DurableObjectNamespace<IncidentSession>;

  UsageGuard:
    DurableObjectNamespace<UsageGuard>;
}

interface SessionFailure {
  status: number;
  error: string;
  retryAfter?: number;
}

// Centralized API response headers.
function json(
  data: unknown,
  status = 200,
  additionalHeaders?: HeadersInit,
): Response {
  const headers = new Headers(
    additionalHeaders,
  );

  headers.set(
    "Cache-Control",
    "no-store",
  );

  headers.set(
    "X-Content-Type-Options",
    "nosniff",
  );

  headers.set(
    "X-Frame-Options",
    "DENY",
  );

  headers.set(
    "Referrer-Policy",
    "no-referrer",
  );

  return Response.json(data, {
    status,
    headers,
  });
}

// Include Retry-After when a global usage limit is reached.
function limitResponse(
  result: Extract<
    GuardResult,
    { allowed: false }
  >,
): Response {
  return json(
    { error: result.error },
    429,
    {
      "Retry-After": String(
        result.retryAfter,
      ),
    },
  );
}

// Convert Durable Object failures into API responses.
function sessionFailureResponse(
  result: SessionFailure,
): Response {
  const headers = new Headers();

  if (
    result.status === 429 &&
    result.retryAfter !== undefined
  ) {
    headers.set(
      "Retry-After",
      String(result.retryAfter),
    );
  }

  return json(
    { error: result.error },
    result.status,
    headers,
  );
}

async function handleRequest(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  const url = new URL(request.url);

  const { pathname } = url;

  const {
    IncidentSession: sessions,
    UsageGuard: guards,
  } = ctx.exports as unknown as WorkerExports;

  // Public health endpoint.
  if (
    request.method === "GET" &&
    pathname === "/api/health"
  ) {
    return json({
      status: "ok",
      service: "incidentpilot-ai",
    });
  }

  // Reject cross-origin mutations.
  validateOrigin(request);

  // Fail closed when the signing secret is missing.
  if (
    typeof env.SESSION_SIGNING_SECRET !== "string" ||
    env.SESSION_SIGNING_SECRET.length < 32
  ) {
    throw new SecurityError(
      503,
      "Security configuration is unavailable.",
    );
  }

  const secret =
    env.SESSION_SIGNING_SECRET;

  // Use Cloudflare's connecting IP rather than
  // client-supplied X-Forwarded-For headers.
  const ip =
    request.headers.get(
      "CF-Connecting-IP",
    ) ?? "local-or-unknown";

  const ipHash =
    await hashRateLimitIdentity(
      ip,
      secret,
    );

  // All Worker instances share the same global guard.
  const guard = guards.getByName("global");

  const requestLimit =
    await guard.allowRequest(
      ipHash,
      "api",
    );

  if (!requestLimit.allowed) {
    return limitResponse(requestLimit);
  }

  // Public scenario catalog.
  if (
    request.method === "GET" &&
    pathname === "/api/scenarios"
  ) {
    return json({
      scenarios: getPublicScenarios(),
    });
  }

  // Validate session cookie integrity and expiration.
  const sessionIdentity =
    await verifyIdentity(
      readCookie(
        request,
        SESSION_COOKIE,
      ),
      SESSION_COOKIE,
      secret,
    );

  // Start or resume an investigation.
  if (
    request.method === "POST" &&
    pathname === "/api/sessions"
  ) {
    const body =
      await readBoundedJson(request);

    if (
      typeof body !== "object" ||
      body === null ||
      !("scenarioId" in body) ||
      typeof body.scenarioId !== "string"
    ) {
      return json(
        {
          error:
            "A scenario ID is required.",
        },
        400,
      );
    }

    const scenario =
      getScenario(body.scenarioId);

    if (!scenario) {
      return json(
        {
          error: "Scenario not found.",
        },
        404,
      );
    }

    // Resuming an active investigation does not
    // require another challenge or creation allowance.
    if (sessionIdentity) {
      const existing = await sessions
        .getByName(sessionIdentity.id)
        .getProgress();

      if (
        existing &&
        existing.status !== "completed"
      ) {
        if (
          existing.scenarioId === scenario.id
        ) {
          return json({
            progress: existing,
          });
        }

        return json(
          {
            error:
              "Complete your active investigation before starting another scenario.",
          },
          409,
        );
      }
    }

    // Throttle creation attempts before Siteverify.
    const startLimit =
      await guard.allowRequest(
        ipHash,
        "start",
      );

    if (!startLimit.allowed) {
      return limitResponse(startLimit);
    }

    const turnstileToken =
      "turnstileToken" in body
        ? body.turnstileToken
        : null;

    await verifyTurnstile(
      request,
      turnstileToken,
      env.TURNSTILE_SECRET_KEY,
    );

    // Restore the anonymous browser identity.
    const browserIdentity =
      await verifyIdentity(
        readCookie(
          request,
          BROWSER_COOKIE,
        ),
        BROWSER_COOKIE,
        secret,
      );

    const browserId =
      browserIdentity?.id ??
      crypto.randomUUID();

    // Reserve a session creation allowance atomically.
    const sessionLimit =
      await guard.reserveSession(
        browserId,
        ipHash,
      );

    if (!sessionLimit.allowed) {
      return limitResponse(sessionLimit);
    }

    // Each investigation has an independent Durable Object.
    const sessionId = crypto.randomUUID();

    const result = await sessions
      .getByName(sessionId)
      .start(scenario.id);

    if (!result.ok) {
      return sessionFailureResponse(result);
    }

    // Sign both cookies using purpose-separated HMACs.
    const sessionToken =
      await signIdentity(
        sessionId,
        SESSION_COOKIE,
        secret,
        SESSION_TTL_SECONDS,
      );

    const browserToken =
      await signIdentity(
        browserId,
        BROWSER_COOKIE,
        secret,
        BROWSER_TTL_SECONDS,
      );

    const headers = new Headers();

    headers.append(
      "Set-Cookie",
      createCookie(
        request,
        SESSION_COOKIE,
        sessionToken,
        SESSION_TTL_SECONDS,
      ),
    );

    headers.append(
      "Set-Cookie",
      createCookie(
        request,
        BROWSER_COOKIE,
        browserToken,
        BROWSER_TTL_SECONDS,
      ),
    );

    return json(
      {
        progress: result.progress,
      },
      201,
      headers,
    );
  }

  // All investigation endpoints require a signed session.
  if (
    pathname.startsWith(
      "/api/sessions/",
    )
  ) {
    if (!sessionIdentity) {
      return json(
        {
          error: "No active session.",
        },
        401,
      );
    }

    const session =
      sessions.getByName(
        sessionIdentity.id,
      );

    // Retrieve current investigation progress.
    if (
      request.method === "GET" &&
      pathname === "/api/sessions/current"
    ) {
      const progress =
        await session.getProgress();

      if (!progress) {
        return json(
          {
            error:
              "Session not found or expired.",
          },
          404,
        );
      }

      return json({ progress });
    }

    // Restore previously inspected evidence and hints.
    if (
      request.method === "GET" &&
      pathname === "/api/sessions/evidence"
    ) {
      const progress =
        await session.getProgress();

      if (!progress) {
        return json(
          {
            error:
              "Session not found or expired.",
          },
          404,
        );
      }

      const scenario = getScenario(
        progress.scenarioId,
      );

      if (!scenario) {
        return json(
          {
            error: "Scenario not found.",
          },
          404,
        );
      }

      const evidence = Object.fromEntries(
        progress.inspected.map(
          (category) => [
            category,
            scenario.evidence[category],
          ],
        ),
      );

      const hints = scenario.hints.slice(
        0,
        progress.hintsUsed,
      );

      return json({
        evidence,
        hints,
        progress,
      });
    }

    // Reveal an evidence category.
    if (
      request.method === "POST" &&
      pathname === "/api/sessions/evidence"
    ) {
      const body =
        await readBoundedJson(request);

      if (
        typeof body !== "object" ||
        body === null ||
        !("category" in body) ||
        !isEvidenceCategory(body.category)
      ) {
        return json(
          {
            error:
              "Category must be metrics, logs, or changes.",
          },
          400,
        );
      }

      const result =
        await session.inspectEvidence(
          body.category,
        );

      if (!result.ok) {
        return sessionFailureResponse(result);
      }

      return json({
        category: result.category,
        evidence: result.evidence,
        progress: result.progress,
      });
    }

    // Reveal the next available hint.
    if (
      request.method === "POST" &&
      pathname === "/api/sessions/hints"
    ) {
      const result =
        await session.requestHint();

      if (!result.ok) {
        return sessionFailureResponse(result);
      }

      return json({
        hint: result.hint,
        hintsRemaining:
          result.hintsRemaining,
        progress: result.progress,
      });
    }

    // Validate and forward a mentor message.
    if (
      request.method === "POST" &&
      pathname === "/api/sessions/messages"
    ) {
      const body =
        await readBoundedJson(request);

      if (
        typeof body !== "object" ||
        body === null ||
        !("message" in body) ||
        typeof body.message !== "string" ||
        !body.message.trim() ||
        body.message.length >
          MAX_MESSAGE_LENGTH
      ) {
        return json(
          {
            error:
              "Message must contain 1 to 1000 characters.",
          },
          400,
        );
      }

      // The session Durable Object handles locking,
      // expiration, attempt limits and AI budget reservation.
      const result =
        await session.sendMessage(
          body.message,
        );

      if (!result.ok) {
        return sessionFailureResponse(result);
      }

      return json({
        reply: result.reply,
        aiAttemptsRemaining:
          result.aiAttemptsRemaining,
        progress: result.progress,
      });
    }

    // Submit a diagnosis for evaluation.
    if (
      request.method === "POST" &&
      pathname === "/api/sessions/diagnosis"
    ) {
      const body =
        await readBoundedJson(request);

      if (!isDiagnosisSubmission(body)) {
        return json(
          {
            error:
              "Root cause and mitigation must each contain 1 to 2000 characters.",
          },
          400,
        );
      }

      // The session Durable Object handles idempotency,
      // expiration, attempt limits and AI budget reservation.
      const evaluation =
        await session.submitDiagnosis(body);

      if (!evaluation.ok) {
        return sessionFailureResponse(
          evaluation,
        );
      }

      return json({
        result: evaluation.result,
        progress: evaluation.progress,
      });
    }

    // Retrieve the stored assessment.
    if (
      request.method === "GET" &&
      pathname === "/api/sessions/results"
    ) {
      const evaluation =
        await session.getResult();

      if (!evaluation.ok) {
        return sessionFailureResponse(
          evaluation,
        );
      }

      return json({
        result: evaluation.result,
      });
    }
  }

  return json(
    {
      error: "Not found.",
    },
    404,
  );
}

// Centralized exception handling.
// Never expose internal errors, secrets or request contents.
export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    try {
      return await handleRequest(
        request,
        env,
        ctx,
      );
    } catch (error) {
      if (error instanceof SecurityError) {
        return json(
          {
            error: error.message,
          },
          error.status,
        );
      }

      console.error(
        JSON.stringify({
          event: "api_request_failed",
          method: request.method,
          errorType:
            error instanceof Error
              ? error.name
              : "UnknownError",
        }),
      );

      return json(
        {
          error:
            "The service is temporarily unavailable.",
        },
        503,
      );
    }
  },
};