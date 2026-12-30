
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { incidentApi } from "../api/client";

import {
  MAX_AI_INTERACTIONS,
  MAX_CHAT_LENGTH,
  MAX_HINTS,
  type EvidenceCategory,
  type RevealedEvidence,
  type SessionProgress,
} from "../types/incident";

type Operation =
  | "restore"
  | "evidence"
  | "hint"
  | "chat"
  | null;

interface UseInvestigationOptions {
  progress: SessionProgress;
  onProgressChange: (progress: SessionProgress) => void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}

export function useInvestigation({
  progress,
  onProgressChange,
}: UseInvestigationOptions) {
  const [evidence, setEvidence] =
    useState<RevealedEvidence>({});

  const [hints, setHints] = useState<string[]>([]);

  const [operation, setOperation] =
    useState<Operation>("restore");

  const [error, setError] =
    useState<string | null>(null);

  const [restored, setRestored] = useState(false);

  const [pendingMessage, setPendingMessage] =
    useState<string | null>(null);

  // Prevent overlapping state-changing requests.
  const operationLock = useRef(false);

  const active = progress.status === "active";

  const aiRemaining = Math.max(
    0,
    MAX_AI_INTERACTIONS - progress.aiAttempts,
  );

  const hintsRemaining = Math.max(
    0,
    MAX_HINTS - progress.hintsUsed,
  );

  // Restore evidence, hints and the latest session snapshot.
  const restore = useCallback(async () => {
    if (operationLock.current) return;

    operationLock.current = true;
    setOperation("restore");
    setError(null);

    try {
      const response =
        await incidentApi.getRevealedEvidence();

      setEvidence(response.evidence);
      setHints(response.hints);
      onProgressChange(response.progress);
      setRestored(true);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      operationLock.current = false;
      setOperation(null);
    }
  }, [onProgressChange]);

  useEffect(() => {
    void restore();
  }, [restore]);

  // Reconcile persisted state after a failed mutation.
  // The server may have consumed an attempt before failing.
  async function synchronize() {
    try {
      const response =
        await incidentApi.getRevealedEvidence();

      setEvidence(response.evidence);
      setHints(response.hints);
      onProgressChange(response.progress);
    } catch {
      setRestored(false);
    }
  }

  async function runOperation(
    nextOperation: Exclude<Operation, "restore" | null>,
    action: () => Promise<void>,
  ): Promise<boolean> {
    if (
      operationLock.current ||
      !active ||
      !restored
    ) {
      return false;
    }

    operationLock.current = true;
    setOperation(nextOperation);
    setError(null);

    try {
      await action();
      return true;
    } catch (error) {
      setError(errorMessage(error));
      await synchronize();
      return false;
    } finally {
      operationLock.current = false;
      setOperation(null);
    }
  }

  async function inspectEvidence(
    category: EvidenceCategory,
  ) {
    // Previously revealed evidence is already available.
    if (evidence[category]) return true;

    return runOperation("evidence", async () => {
      const response =
        await incidentApi.inspectEvidence(category);

      setEvidence((current) => ({
        ...current,
        [response.category]: response.evidence,
      }));

      onProgressChange(response.progress);
    });
  }

  async function requestHint() {
    if (hintsRemaining === 0) return false;

    return runOperation("hint", async () => {
      const response = await incidentApi.requestHint();

      setHints((current) => [
        ...current,
        response.hint,
      ]);

      onProgressChange(response.progress);
    });
  }

  async function sendMessage(message: string) {
    const trimmed = message.trim();

    if (
      !trimmed ||
      trimmed.length > MAX_CHAT_LENGTH ||
      aiRemaining === 0
    ) {
      return false;
    }

    return runOperation("chat", async () => {
      setPendingMessage(trimmed);

      try {
        const response =
          await incidentApi.sendMessage(trimmed);

        // The backend returns authoritative chat history.
        onProgressChange(response.progress);
      } finally {
        setPendingMessage(null);
      }
    });
  }

  return {
    evidence,
    hints,
    operation,
    error,
    restored,
    pendingMessage,

    active,
    aiRemaining,
    hintsRemaining,

    busy: operation !== null,

    restore,
    inspectEvidence,
    requestHint,
    sendMessage,

    clearError: () => setError(null),
  };
}
