import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  AppShell,
  type WorkspacePage,
} from "./components/layout/AppShell";

import {
  ErrorNotice,
} from "./components/ui/primitives";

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

  // Load scenarios and restore persisted session state.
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

      if (restoredProgress) {
        if (restoredProgress.status === "completed") {
          setPage("results");
          setDiagnosisOpen(false);
        } else {
          setPage("investigation");

          // Restore a previously submitted diagnosis
          // when evaluation was interrupted or failed.
          setDiagnosisOpen(
            restoredProgress.diagnosis !== null ||
              restoredProgress.status === "evaluating",
          );
        }
      } else {
        setPage("scenarios");
        setDiagnosisOpen(false);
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

  // Create or resume the anonymous investigation.
  async function startInvestigation() {
    if (startLock.current) return;

    if (progress) {
      setPage(
        progress.status === "completed"
          ? "results"
          : "investigation",
      );

      setDiagnosisOpen(false);
      return;
    }

    startLock.current = true;
    setStarting(true);
    setError(null);

    try {
      const response = await incidentApi.startSession();

      setProgress(response.progress);

      setPage(
        response.progress.status === "completed"
          ? "results"
          : "investigation",
      );

      setDiagnosisOpen(false);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to start the investigation.",
      );
    } finally {
      startLock.current = false;
      setStarting(false);
    }
  }

  function navigate(nextPage: WorkspacePage) {
    setDiagnosisOpen(false);
    setPage(nextPage);
  }

  // Keep the result returned by the backend authoritative.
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

  return (
    <AppShell
      page={page}
      hasSession={progress !== null}
      hasResults={progress?.result != null}
      onNavigate={navigate}
    >
      {page === "scenarios" && (
        <ScenarioLibrary
          scenarios={scenarios}
          progress={progress}
          loading={loading}
          starting={starting}
          error={error}
          onStart={() => void startInvestigation()}
          onRetry={() => void bootstrap()}
        />
      )}

      {page === "investigation" &&
        progress &&
        currentScenario &&
        !diagnosisOpen && (
          <InvestigationPage
            key={progress.startedAt}
            scenario={currentScenario}
            progress={progress}
            onProgressChange={setProgress}
            onDiagnosis={() => setDiagnosisOpen(true)}
            onResults={() => navigate("results")}
          />
        )}

      {page === "investigation" &&
        progress &&
        currentScenario &&
        diagnosisOpen && (
          <DiagnosisPage
            key={progress.startedAt}
            scenario={currentScenario}
            progress={progress}
            onBack={() => setDiagnosisOpen(false)}
            onProgressChange={setProgress}
            onComplete={completeInvestigation}
          />
        )}

      {page === "investigation" &&
        progress &&
        !currentScenario && (
          <ErrorNotice>
            The current incident scenario is unavailable.
          </ErrorNotice>
        )}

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