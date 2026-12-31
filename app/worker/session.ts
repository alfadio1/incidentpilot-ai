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

import {
  UsageGuard,
  type AiOperation,
} from "./usage-guard";

import {
  SESSION_TTL_SECONDS,
} from "./security";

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

function failure(
  status: number,
  error: string,
  retryAfter?: number,
) {
  return {
    ok: false as const,
    status,
    error,
    retryAfter,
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
      evaluationAttempts:
        progress.evaluationAttempts ?? 0,
      status: progress.status ?? "active",
      diagnosis: progress.diagnosis ?? null,
      result: progress.result ?? null,
    };
  }

  // All investigation sessions share one global AI budget.
  private async reserveAiBudget(
    operation: AiOperation,
  ) {
    const { UsageGuard: guards } =
      this.ctx.exports as unknown as {
        UsageGuard:
          DurableObjectNamespace<UsageGuard>;
      };

    const guard = guards.getByName("global");

    return guard.reserveAi(operation);
  }

  // Calculate expiration from the original session start.
  // Activity does not extend the session lifetime.
  private getExpirationTime(
    progress: SessionProgress,
  ): number {
    return (
      Date.parse(progress.startedAt) +
      SESSION_TTL_SECONDS * 1000
    );
  }

  private isExpired(
    progress: SessionProgress,
  ): boolean {
    const expiresAt =
      this.getExpirationTime(progress);

    return (
      !Number.isFinite(expiresAt) ||
      Date.now() >= expiresAt
    );
  }

  // Schedule automatic deletion of investigation data.
  private async scheduleExpiration(
    progress: SessionProgress,
  ): Promise<void> {
    const expiresAt =
      this.getExpirationTime(progress);

    if (!Number.isFinite(expiresAt)) {
      throw new Error("Invalid session expiration");
    }

    await this.ctx.storage.setAlarm(expiresAt);
  }

  // Automatically remove expired investigation data.
  async alarm(): Promise<void> {
    // Allow an already-running AI operation to finish.
    if (this.aiInProgress) {
      await this.ctx.storage.setAlarm(
        Date.now() + 60_000,
      );

      return;
    }

    const stored =
      await this.ctx.storage.get<SessionProgress>(
        this.storageKey,
      );

    if (!stored) {
      return;
    }

    const progress = this.normalize(stored);

    if (!this.isExpired(progress)) {
      await this.scheduleExpiration(progress);
      return;
    }

    await this.ctx.storage.deleteAll();

    console.info(
      JSON.stringify({
        event: "investigation_session_expired",
        scenarioId: progress.scenarioId,
      }),
    );
  }

  // Initialize an investigation for the selected scenario.
  async start(
    scenarioId: string = checkoutIncident.id,
  ) {
    if (!getScenario(scenarioId)) {
      return failure(404, "Scenario not found");
    }

    const result =
      await this.ctx.storage.transaction(
        async (txn) => {
          const stored =
            await txn.get<SessionProgress>(
              this.storageKey,
            );

          if (stored) {
            const progress = this.normalize(stored);

            if (this.isExpired(progress)) {
              return failure(
                410,
                "This investigation has expired.",
              );
            }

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

          await txn.put(
            this.storageKey,
            progress,
          );

          return {
            ok: true as const,
            progress,
          };
        },
      );

    if (result.ok) {
      await this.scheduleExpiration(
        result.progress,
      );
    }

    return result;
  }

  // Restore progress and recover interrupted evaluations.
  async getProgress(): Promise<SessionProgress | null> {
    const progress =
      await this.ctx.storage.transaction(
        async (txn) => {
          const stored =
            await txn.get<SessionProgress>(
              this.storageKey,
            );

          if (!stored) {
            return null;
          }

          const current = this.normalize(stored);

          if (this.isExpired(current)) {
            return null;
          }

          if (
            current.status === "evaluating" &&
            !this.aiInProgress
          ) {
            current.status = "active";

            await txn.put(
              this.storageKey,
              current,
            );
          }

          return current;
        },
      );

    // Schedule cleanup for older sessions that
    // were created before expiration was introduced.
    if (
      progress &&
      (await this.ctx.storage.getAlarm()) === null
    ) {
      await this.scheduleExpiration(progress);
    }

    return progress;
  }

  // Reveal evidence from the selected scenario.
  async inspectEvidence(
    category: EvidenceCategory,
  ) {
    if (!isEvidenceCategory(category)) {
      return failure(
        400,
        "Invalid evidence category",
      );
    }

    return this.ctx.storage.transaction(
      async (txn) => {
        const stored =
          await txn.get<SessionProgress>(
            this.storageKey,
          );

        if (!stored) {
          return failure(
            404,
            "Session not found",
          );
        }

        const progress = this.normalize(stored);

        if (this.isExpired(progress)) {
          return failure(
            410,
            "This investigation has expired. Please start a new investigation.",
          );
        }

        const scenario = getScenario(
          progress.scenarioId,
        );

        if (!scenario) {
          return failure(
            404,
            "Scenario not found",
          );
        }

        if (
          progress.status !== "active" ||
          this.aiInProgress
        ) {
          return failure(
            409,
            "Investigation is not available for changes",
          );
        }

        // Repeated inspection does not duplicate evidence.
        if (!progress.inspected.includes(category)) {
          progress.inspected.push(category);

          await txn.put(
            this.storageKey,
            progress,
          );
        }

        return {
          ok: true as const,
          category,
          evidence: scenario.evidence[category],
          progress,
        };
      },
    );
  }

  // Reveal the next scenario-specific hint.
  async requestHint() {
    return this.ctx.storage.transaction(
      async (txn) => {
        const stored =
          await txn.get<SessionProgress>(
            this.storageKey,
          );

        if (!stored) {
          return failure(
            404,
            "Session not found",
          );
        }

        const progress = this.normalize(stored);

        if (this.isExpired(progress)) {
          return failure(
            410,
            "This investigation has expired. Please start a new investigation.",
          );
        }

        const scenario = getScenario(
          progress.scenarioId,
        );

        if (!scenario) {
          return failure(
            404,
            "Scenario not found",
          );
        }

        if (
          progress.status !== "active" ||
          this.aiInProgress
        ) {
          return failure(
            409,
            "Investigation is not available for changes",
          );
        }

        if (
          progress.hintsUsed >=
          scenario.hints.length
        ) {
          return failure(
            409,
            "No more hints available",
          );
        }

        const hint =
          scenario.hints[progress.hintsUsed];

        progress.hintsUsed += 1;

        await txn.put(
          this.storageKey,
          progress,
        );

        return {
          ok: true as const,
          hint,
          hintsRemaining:
            scenario.hints.length -
            progress.hintsUsed,
          progress,
        };
      },
    );
  }

  // Validate, authorize and execute an AI mentor request.
  async sendMessage(message: string) {
    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > MAX_MESSAGE_LENGTH
    ) {
      return failure(
        400,
        "Invalid message length",
      );
    }

    if (this.aiInProgress) {
      return failure(
        409,
        "An AI request is already in progress",
      );
    }

    this.aiInProgress = true;

    try {
      // Validate the session before reserving global budget.
      const stored =
        await this.ctx.storage.get<SessionProgress>(
          this.storageKey,
        );

      if (!stored) {
        return failure(
          404,
          "Session not found",
        );
      }

      const progress = this.normalize(stored);

      if (this.isExpired(progress)) {
        return failure(
          410,
          "This investigation has expired. Please start a new investigation.",
        );
      }

      const scenario = getScenario(
        progress.scenarioId,
      );

      if (!scenario) {
        return failure(
          404,
          "Scenario not found",
        );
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

      // Reserve global budget before consuming
      // an individual session attempt.
      const budget =
        await this.reserveAiBudget("chat");

      if (!budget.allowed) {
        return failure(
          429,
          budget.error,
          budget.retryAfter,
        );
      }

      // Revalidate and persist the local attempt.
      const reservation =
        await this.ctx.storage.transaction(
          async (txn) => {
            const currentStored =
              await txn.get<SessionProgress>(
                this.storageKey,
              );

            if (!currentStored) {
              return failure(
                404,
                "Session not found",
              );
            }

            const current =
              this.normalize(currentStored);

            if (this.isExpired(current)) {
              return failure(
                410,
                "This investigation has expired.",
              );
            }

            if (current.status !== "active") {
              return failure(
                409,
                "Investigation is not active",
              );
            }

            if (
              current.aiAttempts >=
              MAX_AI_ATTEMPTS
            ) {
              return failure(
                429,
                "AI interaction limit reached",
              );
            }

            current.aiAttempts += 1;

            await txn.put(
              this.storageKey,
              current,
            );

            return {
              ok: true as const,
              progress: current,
            };
          },
        );

      if (!reservation.ok) {
        return reservation;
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
        console.error(
          "workers_ai_request_failed",
        );

        return failure(
          503,
          "AI assistant temporarily unavailable",
        );
      }

      // Persist the successful conversation exchange.
      return await this.ctx.storage.transaction(
        async (txn) => {
          const currentStored =
            await txn.get<SessionProgress>(
              this.storageKey,
            );

          if (!currentStored) {
            return failure(
              404,
              "Session not found",
            );
          }

          const current =
            this.normalize(currentStored);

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

          current.messages.push(
            userMessage,
            assistantMessage,
          );

          await txn.put(
            this.storageKey,
            current,
          );

          return {
            ok: true as const,
            reply: assistantMessage,
            aiAttemptsRemaining:
              MAX_AI_ATTEMPTS -
              current.aiAttempts,
            progress: current,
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
      return failure(
        400,
        "Invalid diagnosis submission",
      );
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
      const stored =
        await this.ctx.storage.get<SessionProgress>(
          this.storageKey,
        );

      if (!stored) {
        return failure(
          404,
          "Session not found",
        );
      }

      const progress = this.normalize(stored);

      if (this.isExpired(progress)) {
        return failure(
          410,
          "This investigation has expired. Please start a new investigation.",
        );
      }

      const scenario = getScenario(
        progress.scenarioId,
      );

      if (!scenario) {
        return failure(
          404,
          "Scenario not found",
        );
      }

      // Return an existing completed result without
      // consuming another AI attempt or budget reservation.
      if (
        progress.status === "completed" &&
        progress.result
      ) {
        return {
          ok: true as const,
          result: progress.result,
          progress,
        };
      }

      if (progress.status !== "active") {
        return failure(
          409,
          "Investigation is not active",
        );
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

      // Reserve global capacity before changing
      // the investigation to evaluating.
      const budget =
        await this.reserveAiBudget("evaluation");

      if (!budget.allowed) {
        return failure(
          429,
          budget.error,
          budget.retryAfter,
        );
      }

      const reservation =
        await this.ctx.storage.transaction(
          async (txn) => {
            const currentStored =
              await txn.get<SessionProgress>(
                this.storageKey,
              );

            if (!currentStored) {
              return failure(
                404,
                "Session not found",
              );
            }

            const current =
              this.normalize(currentStored);

            if (this.isExpired(current)) {
              return failure(
                410,
                "This investigation has expired.",
              );
            }

            if (current.status !== "active") {
              return failure(
                409,
                "Investigation is not active",
              );
            }

            if (
              current.evaluationAttempts >=
              MAX_EVALUATION_ATTEMPTS
            ) {
              return failure(
                429,
                "Evaluation attempt limit reached",
              );
            }

            current.diagnosis = diagnosis;
            current.status = "evaluating";
            current.evaluationAttempts += 1;

            await txn.put(
              this.storageKey,
              current,
            );

            return {
              ok: true as const,
              progress: current,
            };
          },
        );

      if (!reservation.ok) {
        return reservation;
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
        console.error(
          "diagnosis_evaluation_failed",
        );

        // Restore the active state after failed inference.
        await this.ctx.storage.transaction(
          async (txn) => {
            const currentStored =
              await txn.get<SessionProgress>(
                this.storageKey,
              );

            if (!currentStored) {
              return;
            }

            const current =
              this.normalize(currentStored);

            current.status = "active";

            await txn.put(
              this.storageKey,
              current,
            );
          },
        );

        return failure(
          503,
          "Evaluation temporarily unavailable. Retry your diagnosis.",
        );
      }

      // Persist the completed assessment.
      return await this.ctx.storage.transaction(
        async (txn) => {
          const currentStored =
            await txn.get<SessionProgress>(
              this.storageKey,
            );

          if (!currentStored) {
            return failure(
              404,
              "Session not found",
            );
          }

          const current =
            this.normalize(currentStored);

          current.result = result;
          current.status = "completed";

          await txn.put(
            this.storageKey,
            current,
          );

          return {
            ok: true as const,
            result,
            progress: current,
          };
        },
      );
    } finally {
      this.aiInProgress = false;
    }
  }

  // Retrieve an existing completed assessment.
  async getResult() {
    const progress = await this.getProgress();

    if (!progress) {
      return failure(
        404,
        "Session not found",
      );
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