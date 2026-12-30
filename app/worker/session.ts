
import { DurableObject } from "cloudflare:workers";

import {
  checkoutIncident,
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

  // Allow only one AI operation at a time per active object.
  private aiInProgress = false;

  // Normalize sessions created before evaluation was introduced.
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

  // Create or resume an investigation.
  async start(): Promise<SessionProgress> {
    const existing = await this.getProgress();

    if (existing) {
      return existing;
    }

    const progress: SessionProgress = {
      scenarioId: checkoutIncident.id,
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

    await this.ctx.storage.put(
      this.storageKey,
      progress,
    );

    return progress;
  }

  // Recover interrupted evaluation after object restart.
  async getProgress(): Promise<SessionProgress | null> {
    return this.ctx.storage.transaction(async (txn) => {
      const stored = await txn.get<SessionProgress>(
        this.storageKey,
      );

      if (!stored) {
        return null;
      }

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

  // Inspect evidence only while the investigation is active.
  async inspectEvidence(category: EvidenceCategory) {
    if (!isEvidenceCategory(category)) {
      return failure(400, "Invalid evidence category");
    }

    return this.ctx.storage.transaction(async (txn) => {
      const stored = await txn.get<SessionProgress>(
        this.storageKey,
      );

      if (!stored) {
        return failure(404, "Session not found");
      }

      const progress = this.normalize(stored);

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
        evidence: checkoutIncident.evidence[category],
        progress,
      };
    });
  }

  // Reveal the next available hint.
  async requestHint() {
    return this.ctx.storage.transaction(async (txn) => {
      const stored = await txn.get<SessionProgress>(
        this.storageKey,
      );

      if (!stored) {
        return failure(404, "Session not found");
      }

      const progress = this.normalize(stored);

      if (progress.status !== "active") {
        return failure(409, "Investigation is not active");
      }

      if (
        progress.hintsUsed >= checkoutIncident.hints.length
      ) {
        return failure(409, "No more hints available");
      }

      const hint =
        checkoutIncident.hints[progress.hintsUsed];

      progress.hintsUsed += 1;

      await txn.put(this.storageKey, progress);

      return {
        ok: true as const,
        hint,
        hintsRemaining:
          checkoutIncident.hints.length -
          progress.hintsUsed,
        progress,
      };
    });
  }

  // Reserve an AI attempt, generate a reply, and persist memory.
  async sendMessage(message: string) {
    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > MAX_MESSAGE_LENGTH
    ) {
      return failure(400, "Invalid message length");
    }

    if (this.aiInProgress) {
      return failure(409, "An AI request is already in progress");
    }

    this.aiInProgress = true;

    try {
      const reservation =
        await this.ctx.storage.transaction(async (txn) => {
          const stored = await txn.get<SessionProgress>(
            this.storageKey,
          );

          if (!stored) {
            return failure(404, "Session not found");
          }

          const progress = this.normalize(stored);

          if (progress.status !== "active") {
            return failure(409, "Investigation is not active");
          }

          if (progress.aiAttempts >= MAX_AI_ATTEMPTS) {
            return failure(429, "AI interaction limit reached");
          }

          progress.aiAttempts += 1;

          await txn.put(this.storageKey, progress);

          return {
            ok: true as const,
            progress,
          };
        });

      if (!reservation.ok) {
        return reservation;
      }

      let reply: string;

      try {
        reply = await generateAssistantReply(
          this.env.AI,
          checkoutIncident,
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

      return await this.ctx.storage.transaction(
        async (txn) => {
          const stored = await txn.get<SessionProgress>(
            this.storageKey,
          );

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

  // Submit a diagnosis and complete the investigation.
  async submitDiagnosis(submission: DiagnosisSubmission) {
    if (!isDiagnosisSubmission(submission)) {
      return failure(400, "Invalid diagnosis submission");
    }

    if (this.aiInProgress) {
      return failure(409, "An AI request is already in progress");
    }

    const diagnosis: DiagnosisSubmission = {
      rootCause: submission.rootCause.trim(),
      mitigation: submission.mitigation.trim(),
    };

    this.aiInProgress = true;

    try {
      // Persist the submission before external AI inference.
      const reservation =
        await this.ctx.storage.transaction(async (txn) => {
          const stored = await txn.get<SessionProgress>(
            this.storageKey,
          );

          if (!stored) {
            return failure(404, "Session not found");
          }

          const progress = this.normalize(stored);

          // Return the existing result without another AI call.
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
            return failure(429, "Evaluation attempt limit reached");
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

      if (!reservation.ok) {
        return reservation;
      }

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

      let result: InvestigationResult;

      try {
        // External inference must remain outside transactions.
        result = await evaluateDiagnosis(
          this.env.AI,
          checkoutIncident,
          diagnosis,
          reservation.progress.inspected,
          reservation.progress.hintsUsed,
        );
      } catch (error) {
        console.error(
          "diagnosis_evaluation_failed",
          error instanceof Error
            ? error.message
            : "Unknown evaluation error",
        );

        // Preserve the submission and allow another attempt.
        await this.ctx.storage.transaction(async (txn) => {
          const stored = await txn.get<SessionProgress>(
            this.storageKey,
          );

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

      // Atomically persist the final score and completed status.
      return await this.ctx.storage.transaction(
        async (txn) => {
          const stored = await txn.get<SessionProgress>(
            this.storageKey,
          );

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

  // Retrieve the persisted final evaluation.
  async getResult() {
    const progress = await this.getProgress();

    if (!progress) {
      return failure(404, "Session not found");
    }

    if (
      progress.status !== "completed" ||
      !progress.result
    ) {
      return failure(409, "Investigation is not completed");
    }

    return {
      ok: true as const,
      result: progress.result,
    };
  }
}
