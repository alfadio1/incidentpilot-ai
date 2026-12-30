
import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  ClipboardCheck,
  ArrowLeft,
  FileText,
} from "lucide-react";

import styled from "styled-components";

import {
  AppShell,
  type WorkspacePage,
} from "./components/layout/AppShell";

import {
  Button,
  Card,
  Badge,
  MutedText,
  ErrorNotice,
} from "./components/ui/primitives";

import { ScenarioLibrary } from "./features/scenarios/ScenarioLibrary";

import { InvestigationPage } from "./features/investigation/InvestigationPage";

import {
  ApiError,
  incidentApi,
} from "./api/client";

import type {
  Scenario,
  SessionProgress,
} from "./types/incident";

const WorkspacePreview = styled(Card)`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;

  padding: 28px;
`;

const PreviewTitle = styled.h1`
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.7px;
`;

const PreviewIcon = styled.div`
  display: grid;
  place-items: center;

  width: 44px;
  height: 44px;

  color: ${({ theme }) => theme.colors.accent};
  background: ${({ theme }) => theme.colors.accentMuted};

  border-radius: 6px;
`;

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 100;

  display: flex;
  align-items: center;
  justify-content: center;

  padding: 20px;
  background: rgba(0, 0, 0, 0.65);
`;

const Dialog = styled(Card)`
  width: 100%;
  max-width: 460px;
  padding: 24px;

  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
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

  // Load scenarios and restore an existing session.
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

      // Restore the workspace automatically after refresh.
      if (restoredProgress) {
        setPage(
          restoredProgress.status === "completed"
            ? "results"
            : "investigation",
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

  // Create or resume the current investigation.
  async function startInvestigation() {
    if (starting) return;

    if (progress) {
      setPage(
        progress.status === "completed"
          ? "results"
          : "investigation",
      );

      return;
    }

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
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to start the investigation.",
      );
    } finally {
      setStarting(false);
    }
  }

  const currentScenario = scenarios.find(
    (scenario) => scenario.id === progress?.scenarioId,
  );

  return (
    <AppShell
      page={page}
      hasSession={progress !== null}
      hasResults={progress?.result != null}
      onNavigate={setPage}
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
        currentScenario && (
          <InvestigationPage
            key={progress.startedAt}
            scenario={currentScenario}
            progress={progress}
            onProgressChange={setProgress}
            onDiagnosis={() => setDiagnosisOpen(true)}
            onResults={() => setPage("results")}
          />
        )}

      {page === "investigation" &&
        progress &&
        !currentScenario && (
          <ErrorNotice>
            The current incident scenario is unavailable.
          </ErrorNotice>
        )}

      {page === "results" && progress?.result && (
        <WorkspacePreview>
          <PreviewIcon>
            <ClipboardCheck size={24} strokeWidth={1.6} />
          </PreviewIcon>

          <Badge $tone="success">Completed</Badge>

          <PreviewTitle>
            Investigation score: {progress.result.score}/100
          </PreviewTitle>

          <MutedText>
            {progress.result.feedback}
          </MutedText>

          <Button
            $variant="secondary"
            onClick={() => setPage("investigation")}
          >
            <ArrowLeft size={15} />
            Review investigation
          </Button>
        </WorkspacePreview>
      )}

      {diagnosisOpen && (
        <Backdrop
          onClick={() => setDiagnosisOpen(false)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setDiagnosisOpen(false);
            }
          }}
        >
          <Dialog
            role="dialog"
            aria-modal="true"
            aria-labelledby="diagnosis-title"
            onClick={(event) => event.stopPropagation()}
          >
            <PreviewIcon>
              <FileText size={24} strokeWidth={1.6} />
            </PreviewIcon>

            <PreviewTitle id="diagnosis-title">
              Final diagnosis
            </PreviewTitle>

            <MutedText>
              Your investigation progress has been
              preserved. The diagnosis submission form
              and evaluation dashboard will be enabled
              in the next implementation milestone.
            </MutedText>

            <Button
              autoFocus
              onClick={() => setDiagnosisOpen(false)}
            >
              Continue investigation
            </Button>
          </Dialog>
        </Backdrop>
      )}
    </AppShell>
  );
}

export default App;
