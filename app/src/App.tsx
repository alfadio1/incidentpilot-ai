import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import styled from "styled-components";

import {
  AppShell,
  type WorkspacePage,
} from "./components/layout/AppShell";

import {
  Button,
  Card,
  CardBody,
  SectionTitle,
  MutedText,
  ErrorNotice,
} from "./components/ui/primitives";

import {
  TurnstileChallenge,
} from "./components/security/TurnstileChallenge";

import { ScenarioLibrary } from "./features/scenarios/ScenarioLibrary";
import { InvestigationPage } from "./features/investigation/InvestigationPage";
import { DiagnosisPage } from "./features/diagnosis/DiagnosisPage";
import { ResultsPage } from "./features/results/ResultsPage";

import {
  ApiError,
  incidentApi,
} from "./api/client";

import type {
  Scenario,
  SessionProgress,
} from "./types/incident";

const NAVIGATION_STORAGE_KEY =
  "incidentpilot:workspace-navigation:v1";

interface SavedNavigation {
  page: WorkspacePage;
  diagnosisOpen: boolean;
  investigationKey: string | null;
}

// Identify the current investigation without exposing its session token.
function getInvestigationKey(
  progress: SessionProgress | null,
): string | null {
  return progress
    ? `${progress.scenarioId}-${progress.startedAt}`
    : null;
}

// Read the last workspace page selected in this browser tab.
function readNavigation(): SavedNavigation | null {
  try {
    const raw = sessionStorage.getItem(
      NAVIGATION_STORAGE_KEY,
    );

    if (!raw) return null;

    const value: unknown = JSON.parse(raw);

    if (
      typeof value !== "object" ||
      value === null ||
      !("page" in value) ||
      !("diagnosisOpen" in value) ||
      !("investigationKey" in value)
    ) {
      return null;
    }

    if (
      value.page !== "scenarios" &&
      value.page !== "investigation" &&
      value.page !== "results"
    ) {
      return null;
    }

    if (
      typeof value.diagnosisOpen !== "boolean" ||
      (
        value.investigationKey !== null &&
        typeof value.investigationKey !== "string"
      )
    ) {
      return null;
    }

    return {
      page: value.page,
      diagnosisOpen: value.diagnosisOpen,
      investigationKey: value.investigationKey,
    };
  } catch {
    return null;
  }
}

// Persist navigation preferences only, never investigation content.
function saveNavigation(
  page: WorkspacePage,
  diagnosisOpen: boolean,
  progress: SessionProgress | null,
): void {
  try {
    const navigation: SavedNavigation = {
      page,
      diagnosisOpen,
      investigationKey: getInvestigationKey(progress),
    };

    sessionStorage.setItem(
      NAVIGATION_STORAGE_KEY,
      JSON.stringify(navigation),
    );
  } catch {
    // Navigation remains functional if browser storage is unavailable.
  }
}

// Restore a valid workspace page using authoritative backend state.
function resolveNavigation(
  progress: SessionProgress | null,
): {
  page: WorkspacePage;
  diagnosisOpen: boolean;
} {
  if (!progress) {
    return {
      page: "scenarios",
      diagnosisOpen: false,
    };
  }

  const saved = readNavigation();

  if (
    saved &&
    saved.investigationKey === getInvestigationKey(progress)
  ) {
    if (saved.page === "scenarios") {
      return {
        page: "scenarios",
        diagnosisOpen: false,
      };
    }

    if (
      saved.page === "results" &&
      progress.status === "completed" &&
      progress.result
    ) {
      return {
        page: "results",
        diagnosisOpen: false,
      };
    }

    if (saved.page === "investigation") {
      return {
        page: "investigation",
        diagnosisOpen:
          progress.status !== "completed" &&
          (
            saved.diagnosisOpen ||
            progress.status === "evaluating"
          ),
      };
    }
  }

  if (
    progress.status === "completed" &&
    progress.result
  ) {
    return {
      page: "results",
      diagnosisOpen: false,
    };
  }

  return {
    page: "investigation",
    diagnosisOpen:
      progress.status !== "completed" &&
      (
        progress.diagnosis != null ||
        progress.status === "evaluating"
      ),
  };
}

const VerificationCard = styled(Card)`
  max-width: 520px;
  margin: 0 auto
    ${({ theme }) => theme.spacing.xl};
`;

const VerificationContent = styled(CardBody)`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
`;

const VerificationActions = styled.div`
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
`;

function App() {
  const [page, setPage] =
    useState<WorkspacePage>("scenarios");

  const [scenarios, setScenarios] =
    useState<Scenario[]>([]);

  const [progress, setProgress] =
    useState<SessionProgress | null>(null);

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [diagnosisOpen, setDiagnosisOpen] =
    useState(false);

  const startLock = useRef(false);

  const [pendingScenarioId, setPendingScenarioId] =
    useState<string | null>(null);

  const [turnstileToken, setTurnstileToken] =
    useState<string | null>(null);

  const [verificationAttempt, setVerificationAttempt] =
    useState(0);

  // Update the current workspace and persist its navigation state.
  const setWorkspaceView = useCallback(
    (
      nextPage: WorkspacePage,
      openDiagnosis: boolean,
      currentProgress: SessionProgress | null,
    ) => {
      setPage(nextPage);
      setDiagnosisOpen(openDiagnosis);

      saveNavigation(
        nextPage,
        openDiagnosis,
        currentProgress,
      );
    },
    [],
  );

  // Restore the current browser session and selected workspace page.
  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [scenarioResponse, sessionResponse] =
        await Promise.all([
          incidentApi.getScenarios(),

          incidentApi.getCurrentSession().catch(
            (error: unknown) => {
              if (
                error instanceof ApiError &&
                (
                  error.status === 401 ||
                  error.status === 404
                )
              ) {
                return null;
              }

              throw error;
            },
          ),
        ]);

      setScenarios(scenarioResponse.scenarios);

      const restoredProgress =
        sessionResponse?.progress ?? null;

      setProgress(restoredProgress);

      const navigation =
        resolveNavigation(restoredProgress);

      setWorkspaceView(
        navigation.page,
        navigation.diagnosisOpen,
        restoredProgress,
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to initialize the workspace.",
      );
    } finally {
      setLoading(false);
    }
  }, [setWorkspaceView]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Resume an active investigation or request human verification.
  function selectInvestigation(scenarioId: string) {
    if (startLock.current || loading) return;

    if (
      progress &&
      progress.status !== "completed"
    ) {
      if (progress.scenarioId !== scenarioId) {
        setError(
          "Complete your active investigation before starting another scenario.",
        );
        return;
      }

      setError(null);

      setWorkspaceView(
        "investigation",
        progress.status === "evaluating" ||
          progress.diagnosis != null,
        progress,
      );

      return;
    }

    setError(null);
    setTurnstileToken(null);
    setPendingScenarioId(scenarioId);

    setVerificationAttempt(
      (current) => current + 1,
    );
  }

  // Create an investigation after successful Turnstile verification.
  async function startInvestigation() {
    if (
      startLock.current ||
      !pendingScenarioId ||
      !turnstileToken
    ) {
      return;
    }

    startLock.current = true;

    setStarting(true);
    setError(null);

    try {
      const response =
        await incidentApi.startSession(
          pendingScenarioId,
          turnstileToken,
        );

      setProgress(response.progress);

      setPendingScenarioId(null);
      setTurnstileToken(null);

      setWorkspaceView(
        response.progress.status === "completed"
          ? "results"
          : "investigation",
        false,
        response.progress,
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to start the investigation.",
      );

      // Turnstile tokens are single-use.
      setTurnstileToken(null);

      setVerificationAttempt(
        (current) => current + 1,
      );
    } finally {
      startLock.current = false;
      setStarting(false);
    }
  }

  function cancelVerification() {
    if (startLock.current) return;

    setPendingScenarioId(null);
    setTurnstileToken(null);
    setError(null);
  }

  // Prevent navigation to pages without the required backend state.
  function navigate(nextPage: WorkspacePage) {
    if (
      startLock.current ||
      starting ||
      loading
    ) {
      return;
    }

    if (
      nextPage === "investigation" &&
      !progress
    ) {
      return;
    }

    if (
      nextPage === "results" &&
      !progress?.result
    ) {
      return;
    }

    setPendingScenarioId(null);
    setTurnstileToken(null);
    setError(null);

    setWorkspaceView(
      nextPage,
      false,
      progress,
    );
  }

  // Display the authoritative backend evaluation.
  function completeInvestigation(
    completedProgress: SessionProgress,
  ) {
    setProgress(completedProgress);

    setWorkspaceView(
      "results",
      false,
      completedProgress,
    );
  }

  const currentScenario = scenarios.find(
    (scenario) =>
      scenario.id === progress?.scenarioId,
  );

  const pendingScenario = scenarios.find(
    (scenario) =>
      scenario.id === pendingScenarioId,
  );

  const investigationKey =
    getInvestigationKey(progress) ?? "";

  return (
    <AppShell
      page={page}
      hasSession={progress !== null}
      hasResults={progress?.result != null}
      onNavigate={navigate}
    >
      {/* Incident library and human verification */}
      {page === "scenarios" && (
        <>
          {pendingScenarioId && (
            <VerificationCard>
              <VerificationContent>
                <SectionTitle>
                  Human verification
                </SectionTitle>

                <MutedText>
                  Complete this security check before
                  starting your investigation. This helps
                  protect the shared AI service from
                  automated abuse.
                </MutedText>

                <MutedText>
                  Selected incident:{" "}
                  {pendingScenario?.title}
                </MutedText>

                <TurnstileChallenge
                  key={verificationAttempt}
                  onToken={setTurnstileToken}
                />

                {error && (
                  <ErrorNotice>
                    {error}
                  </ErrorNotice>
                )}

                <VerificationActions>
                  <Button
                    $variant="secondary"
                    disabled={starting}
                    onClick={cancelVerification}
                  >
                    Cancel
                  </Button>

                  <Button
                    disabled={
                      starting || !turnstileToken
                    }
                    onClick={() =>
                      void startInvestigation()
                    }
                  >
                    {starting
                      ? "Starting..."
                      : "Begin investigation"}
                  </Button>
                </VerificationActions>
              </VerificationContent>
            </VerificationCard>
          )}

          <ScenarioLibrary
            scenarios={scenarios}
            progress={progress}
            loading={loading}
            starting={starting}
            pendingScenarioId={pendingScenarioId}
            error={
              pendingScenarioId ? null : error
            }
            onStart={selectInvestigation}
            onResults={() => navigate("results")}
            onRetry={() => void bootstrap()}
          />
        </>
      )}

      {/* Active or completed investigation workspace */}
      {page === "investigation" &&
        progress &&
        currentScenario &&
        !diagnosisOpen && (
          <InvestigationPage
            key={investigationKey}
            scenario={currentScenario}
            progress={progress}
            onProgressChange={setProgress}
            onDiagnosis={() =>
              setWorkspaceView(
                "investigation",
                true,
                progress,
              )
            }
            onResults={() => navigate("results")}
          />
        )}

      {/* Diagnosis submission workspace */}
      {page === "investigation" &&
        progress &&
        currentScenario &&
        diagnosisOpen && (
          <DiagnosisPage
            key={investigationKey}
            scenario={currentScenario}
            progress={progress}
            onBack={() =>
              setWorkspaceView(
                "investigation",
                false,
                progress,
              )
            }
            onProgressChange={setProgress}
            onComplete={completeInvestigation}
          />
        )}

      {/* Missing investigation scenario */}
      {page === "investigation" &&
        progress &&
        !currentScenario && (
          <ErrorNotice>
            The current incident scenario is unavailable.
          </ErrorNotice>
        )}

      {/* Completed investigation results */}
      {page === "results" &&
        progress &&
        progress.result &&
        currentScenario && (
          <ResultsPage
            scenario={currentScenario}
            progress={progress}
            result={progress.result}
            onReview={() => navigate("investigation")}
            onLibrary={() => navigate("scenarios")}
          />
        )}

      {/* Missing results scenario */}
      {page === "results" &&
        progress?.result &&
        !currentScenario && (
          <ErrorNotice>
            The incident scenario associated with
            this result is unavailable.
          </ErrorNotice>
        )}
    </AppShell>
  );
}

export default App;