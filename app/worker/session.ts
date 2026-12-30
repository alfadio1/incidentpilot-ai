import { DurableObject } from "cloudflare:workers";

import {
  checkoutIncident,
  getScenario,
  isEvidenceCategory,
  type EvidenceCategory,
} from "./scenarios";

import {
  generateAssistantReply,
  MAX_AI_ATTEMPTS,
  MAX_MESSAGE_LENGTH,
  type ChatMessage,
  type WorkerEnv,
} from "./ai";

import {
  evaluateDiagnosis,
  isDiagnosisSubmission,
  MAX_EVALUATION_ATTEMPTS,
  type DiagnosisSubmission,
  type InvestigationResult,
} from "./evaluation";

export interface SessionProgress {
  scenarioId: string;
  startedAt: string;
  inspected: EvidenceCategory[];
  hintsUsed: number;
  messages: ChatMessage[];
  aiAttempts: number;
  evaluationAttempts: number;
  status: "active" | "evaluating" | "completed";
  diagnosis: DiagnosisSubmission | null;
  result: InvestigationResult | null;
}

function failure(status: number, error: string) {
  return {
    ok: false as const,
    status,
    error,
  };
}

export class IncidentSession extends DurableObject<WorkerEnv> {
  private readonly storageKey = "progress";

  private aiInProgress = false;

  // Maintain compatibility with existing stored sessions.
  private normalize(
    progress: SessionProgress,
  ): SessionProgress {
    return {
      ...progress,
      hintsUsed: progress.hintsUsed ?? 0,
      messages: progress.messages ?? [],
      aiAttempts: progress.aiAttempts ?? 0,
      evaluationAttempts: progress.evaluationAttempts ?? 0,
      status: progress.status ?? "active",
      diagnosis: progress.diagnosis ?? null,
      result: progress.result ?? null,
    };
  }

  // Initialize an investigation for the selected scenario.
  async start(
    scenarioId: string = checkoutIncident.id,
  ) {
    if (!getScenario(scenarioId)) {
      return failure(404, "Scenario not found");
    }

    return this.ctx.storage.transaction(async (txn) => {
      const stored =
        await txn.get<SessionProgress>(this.storageKey);

      if (stored) {
        const progress = this.normalize(stored);

        if (progress.scenarioId !== scenarioId) {
          return failure(
            409,
            "This session belongs to another scenario",
          );
        }

        return {
          ok: true as const,
          progress,
        };
      }

      const progress: SessionProgress = {
        scenarioId,
        startedAt: new Date().toISOString(),
        inspected: [],
        hintsUsed: 0,
        messages: [],
        aiAttempts: 0,
        evaluationAttempts: 0,
        status: "active",
        diagnosis: null,
        result: null,
      };

      await txn.put(this.storageKey, progress);

      return {
        ok: true as const,
        progress,
      };
    });
  }

  // Recover interrupted evaluation state.
  async getProgress(): Promise<SessionProgress | null> {
    return this.ctx.storage.transaction(async (txn) => {
      const stored =
        await txn.get<SessionProgress>(this.storageKey);

      if (!stored) return null;

      const progress = this.normalize(stored);

      if (
        progress.status === "evaluating" &&
        !this.aiInProgress
      ) {
        progress.status = "active";

        await txn.put(this.storageKey, progress);
      }

      return progress;
    });
  }

  // Reveal evidence from the session's selected scenario.
  async inspectEvidence(category: EvidenceCategory) {
    if (!isEvidenceCategory(category)) {
      return failure(400, "Invalid evidence category");
    }

    return this.ctx.storage.transaction(async (txn) => {
      const stored =
        await txn.get<SessionProgress>(this.storageKey);

      if (!stored) {
        return failure(404, "Session not found");
      }

      const progress = this.normalize(stored);
      const scenario = getScenario(progress.scenarioId);

      if (!scenario) {
        return failure(404, "Scenario not found");
      }

      if (progress.status !== "active") {
        return failure(409, "Investigation is not active");
      }

      if (!progress.inspected.includes(category)) {
        progress.inspected.push(category);

        await txn.put(this.storageKey, progress);
      }

      return {
        ok: true as const,
        category,
        evidence: scenario.evidence[category],
        progress,
      };
    });
  }

  // Reveal the next scenario-specific hint.
  async requestHint() {
    return this.ctx.storage.transaction(async (txn) => {
      const stored =
        await txn.get<SessionProgress>(this.storageKey);

      if (!stored) {
        return failure(404, "Session not found");
      }

      const progress = this.normalize(stored);
      const scenario = getScenario(progress.scenarioId);

      if (!scenario) {
        return failure(404, "Scenario not found");
      }

      if (progress.status !== "active") {
        return failure(409, "Investigation is not active");
      }

      if (progress.hintsUsed >= scenario.hints.length) {
        return failure(409, "No more hints available");
      }

      const hint = scenario.hints[progress.hintsUsed];

      progress.hintsUsed += 1;

      await txn.put(this.storageKey, progress);

      return {
        ok: true as const,
        hint,
        hintsRemaining:
          scenario.hints.length - progress.hintsUsed,
        progress,
      };
    });
  }

  // Reserve an AI attempt before making an external AI call.
  async sendMessage(message: string) {
    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > MAX_MESSAGE_LENGTH
    ) {
      return failure(400, "Invalid message length");
    }

    if (this.aiInProgress) {
      return failure(
        409,
        "An AI request is already in progress",
      );
    }

    this.aiInProgress = true;

    try {
      const reservation =
        await this.ctx.storage.transaction(async (txn) => {
          const stored =
            await txn.get<SessionProgress>(this.storageKey);

          if (!stored) {
            return failure(404, "Session not found");
          }

          const progress = this.normalize(stored);

          if (!getScenario(progress.scenarioId)) {
            return failure(404, "Scenario not found");
          }

          if (progress.status !== "active") {
            return failure(
              409,
              "Investigation is not active",
            );
          }

          if (progress.aiAttempts >= MAX_AI_ATTEMPTS) {
            return failure(
              429,
              "AI interaction limit reached",
            );
          }

          progress.aiAttempts += 1;

          await txn.put(this.storageKey, progress);

          return {
            ok: true as const,
            progress,
          };
        });

      if (!reservation.ok) return reservation;

      const scenario = getScenario(
        reservation.progress.scenarioId,
      );

      if (!scenario) {
        return failure(404, "Scenario not found");
      }

      let reply: string;

      try {
        reply = await generateAssistantReply(
          this.env.AI,
          scenario,
          reservation.progress,
          message.trim(),
        );
      } catch {
        console.error("workers_ai_request_failed");

        return failure(
          503,
          "AI assistant temporarily unavailable",
        );
      }

      // Persist the successful conversation exchange.
      return await this.ctx.storage.transaction(
        async (txn) => {
          const stored =
            await txn.get<SessionProgress>(this.storageKey);

          if (!stored) {
            return failure(404, "Session not found");
          }

          const progress = this.normalize(stored);

          const userMessage: ChatMessage = {
            role: "user",
            content: message.trim(),
            createdAt: new Date().toISOString(),
          };

          const assistantMessage: ChatMessage = {
            role: "assistant",
            content: reply,
            createdAt: new Date().toISOString(),
          };

          progress.messages.push(
            userMessage,
            assistantMessage,
          );

          await txn.put(this.storageKey, progress);

          return {
            ok: true as const,
            reply: assistantMessage,
            aiAttemptsRemaining:
              MAX_AI_ATTEMPTS - progress.aiAttempts,
            progress,
          };
        },
      );
    } finally {
      this.aiInProgress = false;
    }
  }

  // Evaluate the diagnosis against its scenario rubric.
  async submitDiagnosis(
    submission: DiagnosisSubmission,
  ) {
    if (!isDiagnosisSubmission(submission)) {
      return failure(400, "Invalid diagnosis submission");
    }

    if (this.aiInProgress) {
      return failure(
        409,
        "An AI request is already in progress",
      );
    }

    const diagnosis: DiagnosisSubmission = {
      rootCause: submission.rootCause.trim(),
      mitigation: submission.mitigation.trim(),
    };

    this.aiInProgress = true;

    try {
      const reservation =
        await this.ctx.storage.transaction(async (txn) => {
          const stored =
            await txn.get<SessionProgress>(this.storageKey);

          if (!stored) {
            return failure(404, "Session not found");
          }

          const progress = this.normalize(stored);

          if (!getScenario(progress.scenarioId)) {
            return failure(404, "Scenario not found");
          }

          if (progress.status === "completed") {
            return {
              ok: true as const,
              progress,
            };
          }

          if (
            progress.evaluationAttempts >=
            MAX_EVALUATION_ATTEMPTS
          ) {
            return failure(
              429,
              "Evaluation attempt limit reached",
            );
          }

          progress.diagnosis = diagnosis;
          progress.status = "evaluating";
          progress.evaluationAttempts += 1;

          await txn.put(this.storageKey, progress);

          return {
            ok: true as const,
            progress,
          };
        });

      if (!reservation.ok) return reservation;

      if (
        reservation.progress.status === "completed" &&
        reservation.progress.result
      ) {
        return {
          ok: true as const,
          result: reservation.progress.result,
          progress: reservation.progress,
        };
      }

      const scenario = getScenario(
        reservation.progress.scenarioId,
      );

      if (!scenario) {
        return failure(404, "Scenario not found");
      }

      let result: InvestigationResult;

      try {
        result = await evaluateDiagnosis(
          this.env.AI,
          scenario,
          diagnosis,
          reservation.progress.inspected,
          reservation.progress.hintsUsed,
        );
      } catch {
        console.error("diagnosis_evaluation_failed");

        await this.ctx.storage.transaction(async (txn) => {
          const stored =
            await txn.get<SessionProgress>(this.storageKey);

          if (stored) {
            const progress = this.normalize(stored);

            progress.status = "active";

            await txn.put(this.storageKey, progress);
          }
        });

        return failure(
          503,
          "Evaluation temporarily unavailable. Retry your diagnosis.",
        );
      }

      // Store the completed result.
      return await this.ctx.storage.transaction(
        async (txn) => {
          const stored =
            await txn.get<SessionProgress>(this.storageKey);

          if (!stored) {
            return failure(404, "Session not found");
          }

          const progress = this.normalize(stored);

          progress.result = result;
          progress.status = "completed";

          await txn.put(this.storageKey, progress);

          return {
            ok: true as const,
            result,
            progress,
          };
        },
      );
    } finally {
      this.aiInProgress = false;
    }
  }

  async getResult() {
    const progress = await this.getProgress();

    if (!progress) {
      return failure(404, "Session not found");
    }

    if (
      progress.status !== "completed" ||
      !progress.result
    ) {
      return failure(
        409,
        "Investigation is not completed",
      );
    }

    return {
      ok: true as const,
      result: progress.result,
    };
  }
}