import type {
  DiagnosisSubmission,
  DiagnosisResponse,
  EvidenceCategory,
  EvidenceResponse,
  HintResponse,
  MessageResponse,
  ResultsResponse,
  RevealedEvidenceResponse,
  ScenariosResponse,
  SessionResponse,
} from "../types/incident";

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);

    this.name = "ApiError";
    this.status = status;
  }
}

// Centralized HTTP request and error handling.
async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);

  headers.set("Accept", "application/json");

  if (options.body) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;

  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "Unable to connect to IncidentPilot AI.",
      0,
    );
  }

  let data: unknown;

  try {
    data = await response.json();
  } catch {
    throw new ApiError(
      "The server returned an invalid response.",
      response.status,
    );
  }

  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof data.error === "string"
        ? data.error
        : "The request could not be completed.";

    throw new ApiError(message, response.status);
  }

  return data as T;
}

function post<T>(
  path: string,
  body?: unknown,
): Promise<T> {
  return request<T>(path, {
    method: "POST",
    body:
      body === undefined
        ? undefined
        : JSON.stringify(body),
  });
}

// Typed investigation API.
export const incidentApi = {
  getScenarios() {
    return request<ScenariosResponse>("/scenarios");
  },

  startSession(
    scenarioId: string,
    turnstileToken: string,
  ) {
    return post<SessionResponse>("/sessions", {
      scenarioId,
      turnstileToken,
    });
  },

  getCurrentSession() {
    return request<SessionResponse>(
      "/sessions/current",
    );
  },

  getRevealedEvidence() {
    return request<RevealedEvidenceResponse>(
      "/sessions/evidence",
    );
  },

  inspectEvidence(category: EvidenceCategory) {
    return post<EvidenceResponse>(
      "/sessions/evidence",
      { category },
    );
  },

  requestHint() {
    return post<HintResponse>("/sessions/hints");
  },

  sendMessage(message: string) {
    return post<MessageResponse>(
      "/sessions/messages",
      { message },
    );
  },

  submitDiagnosis(diagnosis: DiagnosisSubmission) {
    return post<DiagnosisResponse>(
      "/sessions/diagnosis",
      diagnosis,
    );
  },

  getResults() {
    return request<ResultsResponse>(
      "/sessions/results",
    );
  },
};