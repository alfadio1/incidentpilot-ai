import { useState } from "react";

import {
  Activity,
  ArrowRight,
  Database,
  Network,
  ShieldCheck,
  ClipboardCheck,
  Radar,
  MessagesSquare,
  AlertTriangle,
  Play,
  RotateCcw,
  LayoutGrid,
  Info,
} from "lucide-react";

import styled from "styled-components";

import {
  Button,
  Card,
  Badge,
  Spinner,
  MutedText,
  ErrorNotice,
} from "../../components/ui/primitives";

import type {
  Scenario,
  SessionProgress,
} from "../../types/incident";

interface ScenarioLibraryProps {
  scenarios: Scenario[];
  progress: SessionProgress | null;
  loading: boolean;
  starting: boolean;
  pendingScenarioId: string | null;
  error: string | null;

  onStart: (scenarioId: string) => void;
  onResults: () => void;
  onRetry: () => void;
}

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 28px;
`;

const Eyebrow = styled.div`
  color: ${({ theme }) => theme.colors.accent};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1.5px;
  text-transform: uppercase;
`;

const Title = styled.h1`
  margin: 8px 0;
  font-size: clamp(25px, 3vw, 32px);
  font-weight: 600;
  letter-spacing: -1px;
`;

const Introduction = styled.p`
  max-width: 760px;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 13px;
  line-height: 1.9;
`;

const SummaryGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    grid-template-columns: 1fr;
  }
`;

const SummaryCard = styled(Card)`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px;
`;

const SummaryHeading = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;

  svg {
    color: ${({ theme }) => theme.colors.accent};
  }
`;

const SummaryValue = styled.div`
  font-size: 28px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.7px;
  font-variant-numeric: tabular-nums;
`;

const SectionHeading = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
`;

const SectionTitle = styled.h2`
  font-size: 17px;
  font-weight: 600;
`;

const Filter = styled.select`
  min-height: 36px;
  max-width: 100%;
  padding: 8px 12px;

  color: ${({ theme }) => theme.colors.textSecondary};
  background: ${({ theme }) => theme.colors.surface};

  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};

  font: inherit;
  font-size: 12px;
`;

const ScenarioGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.desktop}) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    grid-template-columns: 1fr;
  }
`;

const ScenarioCard = styled(Card)<{
  $selected: boolean;
}>`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;

  border-color: ${({ theme, $selected }) =>
    $selected
      ? theme.colors.accent
      : theme.colors.border};

  transition: ${({ theme }) => theme.transition};

  &:hover {
    border-color: ${({ theme }) =>
      theme.colors.borderStrong};
  }
`;

const ScenarioTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const ScenarioIcon = styled.div`
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  flex-shrink: 0;

  background: ${({ theme }) => theme.colors.accentMuted};
  color: ${({ theme }) => theme.colors.accent};

  border-radius: ${({ theme }) => theme.radius.lg};
`;

const Category = styled.div`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
  font-weight: 500;
`;

const ScenarioTitle = styled.h3`
  margin-top: 6px;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: -0.3px;
`;

const Description = styled.p`
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;
  line-height: 1.8;
`;

const Alert = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 12px;

  background: ${({ theme }) =>
    theme.colors.criticalBackground};

  border-left: 2px solid
    ${({ theme }) => theme.colors.critical};

  border-radius: ${({ theme }) => theme.radius.sm};

  font-size: 11px;
  line-height: 1.8;

  svg {
    color: ${({ theme }) => theme.colors.critical};
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const AlertLabel = styled.div`
  margin-bottom: 4px;
  color: ${({ theme }) => theme.colors.critical};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.7px;
  text-transform: uppercase;
`;

const Metadata = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
`;

const MetadataItem = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const ScenarioFooter = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: auto;
  padding-top: 16px;

  border-top: 1px solid
    ${({ theme }) => theme.colors.border};
`;

const StartButton = styled(Button)`
  width: 100%;
  justify-content: center;
`;

const Notice = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;

  background: ${({ theme }) => theme.colors.infoBackground};

  border: 1px solid
    ${({ theme }) => theme.colors.border};

  border-radius: ${({ theme }) => theme.radius.md};

  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;
  line-height: 1.8;

  svg {
    flex-shrink: 0;
    margin-top: 3px;
    color: ${({ theme }) => theme.colors.info};
  }
`;

const WorkflowGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    grid-template-columns: 1fr;
  }
`;

const WorkflowCard = styled(Card)`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px;
`;

const WorkflowNumber = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;

  color: ${({ theme }) => theme.colors.accent};
  font-size: 11px;
  font-weight: 600;
`;

const WorkflowTitle = styled.h3`
  font-size: 14px;
  font-weight: 600;
`;

const LoadingCard = styled(Card)`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 180px;
  padding: 24px;
`;

const ErrorContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
`;

function getScenarioIcon(category: string) {
  switch (category) {
    case "Database reliability":
      return Database;

    case "Distributed systems":
      return Network;

    case "Application security":
      return ShieldCheck;

    default:
      return Activity;
  }
}

const workflow = [
  {
    title: "Investigate",
    description:
      "Inspect metrics, application logs and deployment changes to identify relevant signals.",
    icon: Radar,
  },
  {
    title: "Analyze",
    description:
      "Discuss hypotheses with the AI mentor and request optional investigation hints.",
    icon: MessagesSquare,
  },
  {
    title: "Resolve",
    description:
      "Submit your diagnosis and mitigation strategy, then review your assessment.",
    icon: ClipboardCheck,
  },
];

export function ScenarioLibrary({
  scenarios,
  progress,
  loading,
  starting,
  pendingScenarioId,
  error,
  onStart,
  onResults,
  onRetry,
}: ScenarioLibraryProps) {
  const [difficulty, setDifficulty] =
    useState("all");

  const active =
    progress !== null &&
    progress.status !== "completed";

  const completed =
    progress?.status === "completed";

  const verificationPending =
    pendingScenarioId !== null;

  const filteredScenarios = scenarios.filter(
    (scenario) =>
      difficulty === "all" ||
      scenario.difficulty === difficulty,
  );

  const currentScenario = scenarios.find(
    (scenario) =>
      scenario.id === progress?.scenarioId,
  );

  function selectScenario(scenarioId: string) {
    if (
      starting ||
      loading ||
      verificationPending
    ) {
      return;
    }

    // Starting another investigation replaces the current
    // browser session's accessible result.
    if (completed) {
      const confirmed = window.confirm(
        "Start a new investigation? Your previous result will no longer be accessible from this workspace.",
      );

      if (!confirmed) return;
    }

    onStart(scenarioId);
  }

  return (
    <Page>
      <div>
        <Eyebrow>Operations workspace</Eyebrow>

        <Title>Incident response lab</Title>

        <Introduction>
          Practice production incident investigation across
          database systems, distributed services and
          application security. Analyze operational evidence,
          collaborate with an AI mentor and develop effective
          recovery strategies.
        </Introduction>
      </div>

      <SummaryGrid>
        <SummaryCard>
          <SummaryHeading>
            Available scenarios
            <LayoutGrid size={17} />
          </SummaryHeading>

          <SummaryValue>
            {loading ? "—" : scenarios.length}
          </SummaryValue>

          <MutedText>
            Simulated production incidents
          </MutedText>
        </SummaryCard>

        <SummaryCard>
          <SummaryHeading>
            Active investigation
            <Radar size={17} />
          </SummaryHeading>

          <SummaryValue>
            {active ? "01" : "00"}
          </SummaryValue>

          <MutedText>
            {active
              ? "Investigation in progress"
              : "No active investigation"}
          </MutedText>
        </SummaryCard>

        <SummaryCard>
          <SummaryHeading>
            Latest assessment
            <ClipboardCheck size={17} />
          </SummaryHeading>

          <SummaryValue>
            {progress?.result
              ? `${progress.result.score}/100`
              : "—"}
          </SummaryValue>

          {completed && progress?.result ? (
            <div>
              <Button
                $variant="ghost"
                disabled={
                  starting || verificationPending
                }
                onClick={onResults}
              >
                View latest result
                <ArrowRight size={14} />
              </Button>
            </div>
          ) : (
            <MutedText>
              No completed assessment
            </MutedText>
          )}
        </SummaryCard>
      </SummaryGrid>

      {error && (
        <ErrorContainer>
          <ErrorNotice>
            {error}
          </ErrorNotice>

          <Button
            $variant="secondary"
            onClick={onRetry}
            disabled={
              loading ||
              starting ||
              verificationPending
            }
          >
            <RotateCcw size={14} />
            Refresh workspace
          </Button>
        </ErrorContainer>
      )}

      {active && (
        <Notice>
          <Info size={16} />

          <span>
            You have an active investigation
            {currentScenario
              ? `: ${currentScenario.title}.`
              : "."}{" "}
            Resume and complete it before starting
            another incident.
          </span>
        </Notice>
      )}

      <section>
        <SectionHeading>
          <SectionTitle>
            Incident library
          </SectionTitle>

          <Filter
            id="scenario-difficulty"
            name="difficulty"
            aria-label="Filter scenarios by difficulty"
            value={difficulty}
            onChange={(event) =>
              setDifficulty(event.target.value)
            }
          >
            <option value="all">
              All difficulties
            </option>

            <option value="Intermediate">
              Intermediate
            </option>

            <option value="Advanced">
              Advanced
            </option>
          </Filter>
        </SectionHeading>

        {loading ? (
          <LoadingCard>
            <Spinner />
            Loading incident scenarios...
          </LoadingCard>
        ) : (
          <ScenarioGrid>
            {filteredScenarios.map((scenario) => {
              const Icon = getScenarioIcon(
                scenario.category,
              );

              const selected =
                progress?.scenarioId === scenario.id;

              const inProgress =
                active && selected;

              const isCompleted =
                completed && selected;

              const locked =
                active && !selected;

              const awaitingVerification =
                pendingScenarioId === scenario.id;

              const startingThisScenario =
                starting && awaitingVerification;

              return (
                <ScenarioCard
                  key={scenario.id}
                  $selected={
                    selected || awaitingVerification
                  }
                >
                  <ScenarioTop>
                    <ScenarioIcon>
                      <Icon
                        size={22}
                        strokeWidth={1.7}
                      />
                    </ScenarioIcon>

                    <Badge
                      $tone={
                        scenario.difficulty === "Advanced"
                          ? "warning"
                          : "neutral"
                      }
                    >
                      {scenario.difficulty}
                    </Badge>
                  </ScenarioTop>

                  <div>
                    <Category>
                      {scenario.category}
                    </Category>

                    <ScenarioTitle>
                      {scenario.title}
                    </ScenarioTitle>
                  </div>

                  <Description>
                    {scenario.description}
                  </Description>

                  <Alert>
                    <AlertTriangle size={15} />

                    <div>
                      <AlertLabel>
                        Incident alert
                      </AlertLabel>

                      {scenario.alert}
                    </div>
                  </Alert>

                  <Metadata>
                    <MetadataItem>
                      <Database size={13} />
                      3 evidence categories
                    </MetadataItem>

                    <MetadataItem>
                      <MessagesSquare size={13} />
                      AI mentor
                    </MetadataItem>
                  </Metadata>

                  <ScenarioFooter>
                    {inProgress && (
                      <Badge $tone="info">
                        In progress
                      </Badge>
                    )}

                    {isCompleted && (
                      <Badge $tone="success">
                        Completed
                      </Badge>
                    )}

                    <StartButton
                      disabled={
                        starting ||
                        locked ||
                        verificationPending
                      }
                      $variant={
                        locked
                          ? "secondary"
                          : "primary"
                      }
                      onClick={() =>
                        selectScenario(scenario.id)
                      }
                    >
                      {startingThisScenario ? (
                        <Spinner />
                      ) : awaitingVerification ? (
                        <ShieldCheck size={15} />
                      ) : inProgress ? (
                        <ArrowRight size={15} />
                      ) : isCompleted ? (
                        <RotateCcw size={15} />
                      ) : (
                        <Play size={15} />
                      )}

                      {startingThisScenario
                        ? "Starting investigation..."
                        : awaitingVerification
                          ? "Awaiting verification"
                          : locked
                            ? "Investigation locked"
                            : inProgress
                              ? "Resume investigation"
                              : isCompleted
                                ? "Investigate again"
                                : "Start investigation"}
                    </StartButton>

                    {isCompleted && (
                      <StartButton
                        $variant="secondary"
                        disabled={
                          starting ||
                          verificationPending
                        }
                        onClick={onResults}
                      >
                        <ClipboardCheck size={15} />
                        View results
                      </StartButton>
                    )}
                  </ScenarioFooter>
                </ScenarioCard>
              );
            })}
          </ScenarioGrid>
        )}

        {!loading &&
          filteredScenarios.length === 0 &&
          !error && (
            <MutedText>
              No scenarios match the selected difficulty.
            </MutedText>
          )}
      </section>

      <section>
        <SectionHeading>
          <SectionTitle>
            Investigation workflow
          </SectionTitle>
        </SectionHeading>

        <WorkflowGrid>
          {workflow.map((step, index) => (
            <WorkflowCard key={step.title}>
              <WorkflowNumber>
                <step.icon size={18} />
                STEP 0{index + 1}
              </WorkflowNumber>

              <WorkflowTitle>
                {step.title}
              </WorkflowTitle>

              <Description>
                {step.description}
              </Description>
            </WorkflowCard>
          ))}
        </WorkflowGrid>
      </section>
    </Page>
  );
}