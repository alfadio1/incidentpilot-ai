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

// Human verification card and layout.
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

  // Human verification state.
  const [pendingScenarioId, setPendingScenarioId] =
    useState<string | null>(null);

  const [turnstileToken, setTurnstileToken] =
    useState<string | null>(null);

  const [verificationAttempt, setVerificationAttempt] =
    useState(0);

  // Restore the current browser session.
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
                (error.status === 401 ||
                  error.status === 404)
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

      if (!restoredProgress) {
        setPage("scenarios");
        setDiagnosisOpen(false);
        return;
      }

      if (restoredProgress.status === "completed") {
        setPage("results");
        setDiagnosisOpen(false);
      } else {
        setPage("investigation");

        setDiagnosisOpen(
          restoredProgress.diagnosis !== null ||
            restoredProgress.status === "evaluating",
        );
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to initialize the workspace.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Resume an active investigation or initiate
  // human verification for a new investigation.
  function selectInvestigation(
    scenarioId: string,
  ) {
    if (startLock.current) return;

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

      setDiagnosisOpen(
        progress.status === "evaluating" ||
          progress.diagnosis !== null,
      );

      setPage("investigation");
      return;
    }

    setError(null);
    setTurnstileToken(null);
    setPendingScenarioId(scenarioId);

    setVerificationAttempt(
      (current) => current + 1,
    );
  }

  // Create a new investigation after successful
  // Turnstile human verification.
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
      setDiagnosisOpen(false);

      setPendingScenarioId(null);
      setTurnstileToken(null);

      setPage(
        response.progress.status === "completed"
          ? "results"
          : "investigation",
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to start the investigation.",
      );

      // Turnstile tokens are single-use.
      // Generate a fresh challenge after failure.
      setTurnstileToken(null);

      setVerificationAttempt(
        (current) => current + 1,
      );
    } finally {
      startLock.current = false;
      setStarting(false);
    }
  }

  // Cancel pending human verification.
  function cancelVerification() {
    if (startLock.current) return;

    setPendingScenarioId(null);
    setTurnstileToken(null);
    setError(null);
  }

  // Navigate between workspace pages.
  function navigate(nextPage: WorkspacePage) {
    if (startLock.current || starting) return;

    setPendingScenarioId(null);
    setTurnstileToken(null);

    setDiagnosisOpen(false);
    setPage(nextPage);
  }

  // Display the authoritative backend evaluation.
  function completeInvestigation(
    completedProgress: SessionProgress,
  ) {
    setProgress(completedProgress);
    setDiagnosisOpen(false);
    setPage("results");
  }

  const currentScenario = scenarios.find(
    (scenario) => scenario.id === progress?.scenarioId,
  );

  const pendingScenario = scenarios.find(
    (scenario) => scenario.id === pendingScenarioId,
  );

  const investigationKey = progress
    ? `${progress.scenarioId}-${progress.startedAt}`
    : "";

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

      {/* Active investigation workspace */}
      {page === "investigation" &&
        progress &&
        currentScenario &&
        !diagnosisOpen && (
          <InvestigationPage
            key={investigationKey}
            scenario={currentScenario}
            progress={progress}
            onProgressChange={setProgress}
            onDiagnosis={() => setDiagnosisOpen(true)}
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
            onBack={() => setDiagnosisOpen(false)}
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