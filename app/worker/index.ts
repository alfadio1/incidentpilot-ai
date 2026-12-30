import {
  getScenario,
  getPublicScenarios,
  isEvidenceCategory,
} from "./scenarios";

import {
  MAX_MESSAGE_LENGTH,
  type WorkerEnv,
} from "./ai";

import { isDiagnosisSubmission } from "./evaluation";

import { IncidentSession } from "./session";

export { IncidentSession };

const COOKIE_NAME = "incidentpilot_session";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sessionIdFromCookie(
  request: Request,
): string | null {
  const cookie = (request.headers.get("Cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));

  const id = cookie?.slice(COOKIE_NAME.length + 1);

  return id && UUID_PATTERN.test(id) ? id : null;
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

async function readJson(
  request: Request,
): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export default {
  async fetch(
    request: Request,
    _env: WorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    const { IncidentSession: sessions } =
      ctx.exports as unknown as {
        IncidentSession:
          DurableObjectNamespace<IncidentSession>;
      };

    // Health endpoint.
    if (
      request.method === "GET" &&
      pathname === "/api/health"
    ) {
      return json({
        status: "ok",
        service: "incidentpilot-ai",
      });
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

    // Start or resume an investigation.
    if (
      request.method === "POST" &&
      pathname === "/api/sessions"
    ) {
      const body = await readJson(request);

      if (
        typeof body !== "object" ||
        body === null ||
        !("scenarioId" in body) ||
        typeof body.scenarioId !== "string"
      ) {
        return json(
          { error: "A scenario ID is required" },
          400,
        );
      }

      const scenario = getScenario(body.scenarioId);

      if (!scenario) {
        return json({ error: "Scenario not found" }, 404);
      }

      const currentId = sessionIdFromCookie(request);

      if (currentId) {
        const existing = await sessions
          .getByName(currentId)
          .getProgress();

        if (existing && existing.status !== "completed") {
          if (existing.scenarioId === scenario.id) {
            return json({ progress: existing });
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

      // Each new investigation receives its own Durable Object.
      const sessionId = crypto.randomUUID();

      const result = await sessions
        .getByName(sessionId)
        .start(scenario.id);

      if (!result.ok) {
        return json(
          { error: result.error },
          result.status,
        );
      }

      const secure =
        url.protocol === "https:" ? "; Secure" : "";

      const cookie =
        `${COOKIE_NAME}=${sessionId}; Path=/; HttpOnly; ` +
        `SameSite=Strict; Max-Age=86400${secure}`;

      return Response.json(
        { progress: result.progress },
        {
          status: 201,
          headers: {
            "Set-Cookie": cookie,
            "Cache-Control": "no-store",
          },
        },
      );
    }

    // All investigation operations use the current session.
    if (pathname.startsWith("/api/sessions/")) {
      const sessionId = sessionIdFromCookie(request);

      if (!sessionId) {
        return json({ error: "No active session" }, 401);
      }

      const session = sessions.getByName(sessionId);

      if (
        request.method === "GET" &&
        pathname === "/api/sessions/current"
      ) {
        const progress = await session.getProgress();

        if (!progress) {
          return json({ error: "Session not found" }, 404);
        }

        return json({ progress });
      }

      // Restore previously revealed evidence and hints.
      if (
        request.method === "GET" &&
        pathname === "/api/sessions/evidence"
      ) {
        const progress = await session.getProgress();

        if (!progress) {
          return json({ error: "Session not found" }, 404);
        }

        const scenario = getScenario(progress.scenarioId);

        if (!scenario) {
          return json({ error: "Scenario not found" }, 404);
        }

        const evidence = Object.fromEntries(
          progress.inspected.map((category) => [
            category,
            scenario.evidence[category],
          ]),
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

      if (
        request.method === "POST" &&
        pathname === "/api/sessions/evidence"
      ) {
        const body = await readJson(request);

        if (
          typeof body !== "object" ||
          body === null ||
          !("category" in body) ||
          !isEvidenceCategory(body.category)
        ) {
          return json(
            {
              error: "Category must be metrics, logs, or changes",
            },
            400,
          );
        }

        const result = await session.inspectEvidence(
          body.category,
        );

        if (!result.ok) {
          return json(
            { error: result.error },
            result.status,
          );
        }

        return json({
          category: result.category,
          evidence: result.evidence,
          progress: result.progress,
        });
      }

      if (
        request.method === "POST" &&
        pathname === "/api/sessions/hints"
      ) {
        const result = await session.requestHint();

        if (!result.ok) {
          return json(
            { error: result.error },
            result.status,
          );
        }

        return json({
          hint: result.hint,
          hintsRemaining: result.hintsRemaining,
          progress: result.progress,
        });
      }

      if (
        request.method === "POST" &&
        pathname === "/api/sessions/messages"
      ) {
        const body = await readJson(request);

        if (
          typeof body !== "object" ||
          body === null ||
          !("message" in body) ||
          typeof body.message !== "string" ||
          !body.message.trim() ||
          body.message.length > MAX_MESSAGE_LENGTH
        ) {
          return json(
            {
              error: "Message must contain 1 to 1000 characters",
            },
            400,
          );
        }

        const result = await session.sendMessage(
          body.message,
        );

        if (!result.ok) {
          return json(
            { error: result.error },
            result.status,
          );
        }

        return json({
          reply: result.reply,
          aiAttemptsRemaining: result.aiAttemptsRemaining,
          progress: result.progress,
        });
      }

      if (
        request.method === "POST" &&
        pathname === "/api/sessions/diagnosis"
      ) {
        const body = await readJson(request);

        if (!isDiagnosisSubmission(body)) {
          return json(
            {
              error:
                "Root cause and mitigation must each contain 1 to 2000 characters",
            },
            400,
          );
        }

        const evaluation =
          await session.submitDiagnosis(body);

        if (!evaluation.ok) {
          return json(
            { error: evaluation.error },
            evaluation.status,
          );
        }

        return json({
          result: evaluation.result,
          progress: evaluation.progress,
        });
      }

      if (
        request.method === "GET" &&
        pathname === "/api/sessions/results"
      ) {
        const evaluation = await session.getResult();

        if (!evaluation.ok) {
          return json(
            { error: evaluation.error },
            evaluation.status,
          );
        }

        return json({
          result: evaluation.result,
        });
      }
    }

    return json({ error: "Not found" }, 404);
  },
};