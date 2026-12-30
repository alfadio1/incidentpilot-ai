
import { useCallback, useEffect, useState } from "react";

import {
  Radar,
  ClipboardCheck,
  ArrowLeft,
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
} from "./components/ui/primitives";

import { ScenarioLibrary } from "./features/scenarios/ScenarioLibrary";

import { ApiError, incidentApi } from "./api/client";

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

  // Load public scenarios and restore an existing session.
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
      setProgress(sessionResponse?.progress ?? null);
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
    if (starting) {
      return;
    }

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

      {page === "investigation" && progress && (
        <WorkspacePreview>
          <PreviewIcon>
            <Radar size={24} strokeWidth={1.6} />
          </PreviewIcon>

          <Badge $tone="warning">
            Investigation workspace
          </Badge>

          <PreviewTitle>
            {currentScenario?.title ?? progress.scenarioId}
          </PreviewTitle>

          <MutedText>
            Session successfully connected.
            The evidence explorer and AI mentor will be
            introduced in the next implementation milestone.
          </MutedText>

          <MutedText>
            Evidence inspected: {progress.inspected.length}/3
          </MutedText>

          <Button
            $variant="secondary"
            onClick={() => setPage("scenarios")}
          >
            <ArrowLeft size={15} />
            Back to incident library
          </Button>
        </WorkspacePreview>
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
            onClick={() => setPage("scenarios")}
          >
            <ArrowLeft size={15} />
            Back to incident library
          </Button>
        </WorkspacePreview>
      )}
    </AppShell>
  );
}

export default App;
