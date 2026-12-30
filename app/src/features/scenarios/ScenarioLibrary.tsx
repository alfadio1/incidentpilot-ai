
import {
  ArrowRight,
  Activity,
  Database,
  BookOpen,
  MessagesSquare,
  ClipboardCheck,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";

import styled from "styled-components";

import {
  Button,
  Card,
  Badge,
  Spinner,
  ErrorNotice,
  MutedText,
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
  error: string | null;
  onStart: () => void;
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

const PageTitle = styled.h1`
  margin-top: 8px;

  font-size: clamp(24px, 3vw, 32px);
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -1.2px;
`;

const PageDescription = styled.p`
  max-width: 680px;
  margin-top: 10px;

  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 14px;
  line-height: 1.8;
`;

const Overview = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    grid-template-columns: 1fr;
  }
`;

const OverviewCard = styled(Card)`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
`;

const OverviewIcon = styled.div`
  display: grid;
  place-items: center;

  width: 42px;
  height: 42px;
  flex-shrink: 0;

  background: ${({ theme }) => theme.colors.surfaceRaised};
  color: ${({ theme }) => theme.colors.accent};
  border-radius: 6px;
`;

const OverviewLabel = styled.div`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 12px;
`;

const OverviewValue = styled.div`
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.6px;
`;

const SectionHeading = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  margin-bottom: 14px;

  h2 {
    font-size: 16px;
    font-weight: 600;
  }
`;

const ScenarioCard = styled(Card)`
  overflow: hidden;

  transition: border-color
    ${({ theme }) => theme.transition};

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderStrong};
  }
`;

const ScenarioContent = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 20px;
  padding: 24px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    flex-direction: column;
    gap: 14px;
    padding: 18px;
  }
`;

const ScenarioIcon = styled.div`
  display: grid;
  place-items: center;

  width: 48px;
  height: 48px;
  flex-shrink: 0;

  background: ${({ theme }) => theme.colors.accentMuted};
  color: ${({ theme }) => theme.colors.accent};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 8px;
`;

const ScenarioDetails = styled.div`
  flex: 1;
  min-width: 0;
`;

const ScenarioMeta = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 10px;
`;

const ScenarioId = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.typography.monoFamily};
  font-size: 11px;
`;

const ScenarioTitle = styled.h3`
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.4px;
`;

const Description = styled.p`
  margin-top: 8px;
  max-width: 760px;

  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 13px;
  line-height: 1.8;
`;

const Alert = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;

  margin-top: 18px;
  padding: 12px 14px;

  background: ${({ theme }) =>
    theme.colors.criticalBackground};

  border-left: 2px solid
    ${({ theme }) => theme.colors.critical};

  border-radius: 3px;

  color: ${({ theme }) => theme.colors.critical};
  font-size: 12px;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const ScenarioFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;

  padding: 16px 24px;

  border-top: 1px solid
    ${({ theme }) => theme.colors.border};

  background: ${({ theme }) => theme.colors.sidebar};

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    align-items: stretch;
    flex-direction: column;
    padding: 16px 18px;
  }
`;

const Features = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
`;

const Feature = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
`;

const Workflow = styled(Card)`
  padding: 24px;
`;

const WorkflowGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
  margin-top: 20px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    grid-template-columns: 1fr;
  }
`;

const WorkflowStep = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
`;

const StepNumber = styled.div`
  display: grid;
  place-items: center;

  width: 30px;
  height: 30px;
  flex-shrink: 0;

  color: ${({ theme }) => theme.colors.accent};
  background: ${({ theme }) => theme.colors.accentMuted};

  border-radius: 5px;

  font-family: ${({ theme }) => theme.typography.monoFamily};
  font-size: 12px;
`;

const StepTitle = styled.h3`
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 5px;
`;

const Loading = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 30px 0;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ErrorActions = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
`;

const steps = [
  {
    title: "Investigate the incident",
    description:
      "Inspect metrics, application logs and recent deployment changes.",
  },
  {
    title: "Collaborate with AI",
    description:
      "Ask technical questions and validate hypotheses with your incident mentor.",
  },
  {
    title: "Diagnose and resolve",
    description:
      "Submit a root cause and mitigation strategy for structured evaluation.",
  },
];

export function ScenarioLibrary({
  scenarios,
  progress,
  loading,
  starting,
  error,
  onStart,
  onRetry,
}: ScenarioLibraryProps) {
  const completed = progress?.status === "completed";

  return (
    <Page>
      <div>
        <Eyebrow>Operations workspace</Eyebrow>

        <PageTitle>Incident response lab</PageTitle>

        <PageDescription>
          Investigate simulated production outages,
          analyze operational evidence, and strengthen
          your incident response skills with an
          AI-powered engineering mentor.
        </PageDescription>
      </div>

      <Overview>
        <OverviewCard>
          <OverviewIcon>
            <Database size={21} strokeWidth={1.6} />
          </OverviewIcon>
          <div>
            <OverviewLabel>Available scenarios</OverviewLabel>
            <OverviewValue>
              {loading ? "—" : scenarios.length}
            </OverviewValue>
          </div>
        </OverviewCard>

        <OverviewCard>
          <OverviewIcon>
            <Activity size={21} strokeWidth={1.6} />
          </OverviewIcon>
          <div>
            <OverviewLabel>Active investigation</OverviewLabel>
            <OverviewValue>
              {loading
                ? "—"
                : progress && !completed
                  ? "01"
                  : "00"}
            </OverviewValue>
          </div>
        </OverviewCard>

        <OverviewCard>
          <OverviewIcon>
            <ClipboardCheck size={21} strokeWidth={1.6} />
          </OverviewIcon>
          <div>
            <OverviewLabel>Latest score</OverviewLabel>
            <OverviewValue>
              {progress?.result
                ? `${progress.result.score}/100`
                : "—"}
            </OverviewValue>
          </div>
        </OverviewCard>
      </Overview>

      <section>
        <SectionHeading>
          <h2>Incident library</h2>
          <MutedText>
            {loading
              ? "Loading"
              : `${scenarios.length} available`}
          </MutedText>
        </SectionHeading>

        {error && (
          <ErrorActions>
            <ErrorNotice>{error}</ErrorNotice>
            <Button
              $variant="secondary"
              onClick={onRetry}
              disabled={loading || starting}
            >
              Try again
            </Button>
          </ErrorActions>
        )}

        {loading && (
          <Loading>
            <Spinner />
            Loading incident scenarios...
          </Loading>
        )}

        {!loading &&
          scenarios.map((scenario) => {
            const matchingSession =
              progress?.scenarioId === scenario.id;

            return (
              <ScenarioCard key={scenario.id}>
                <ScenarioContent>
                  <ScenarioIcon>
                    <Database size={25} strokeWidth={1.6} />
                  </ScenarioIcon>

                  <ScenarioDetails>
                    <ScenarioMeta>
                      <ScenarioId>{scenario.id}</ScenarioId>

                      {matchingSession && (
                        <Badge
                          $tone={
                            completed ? "success" : "warning"
                          }
                        >
                          {completed
                            ? "Completed"
                            : "In progress"}
                        </Badge>
                      )}
                    </ScenarioMeta>

                    <ScenarioTitle>
                      {scenario.title}
                    </ScenarioTitle>

                    <Description>
                      {scenario.description}
                    </Description>

                    <Alert>
                      <AlertTriangle size={15} />
                      <span>{scenario.alert}</span>
                    </Alert>
                  </ScenarioDetails>
                </ScenarioContent>

                <ScenarioFooter>
                  <Features>
                    <Feature>
                      <BookOpen size={14} />
                      Evidence analysis
                    </Feature>

                    <Feature>
                      <MessagesSquare size={14} />
                      AI mentor
                    </Feature>

                    <Feature>
                      <ShieldCheck size={14} />
                      Diagnosis evaluation
                    </Feature>
                  </Features>

                  <Button
                    onClick={onStart}
                    disabled={starting}
                  >
                    {starting ? (
                      <>
                        <Spinner />
                        Opening workspace
                      </>
                    ) : (
                      <>
                        {matchingSession
                          ? completed
                            ? "View results"
                            : "Resume investigation"
                          : "Start investigation"}

                        <ArrowRight size={15} />
                      </>
                    )}
                  </Button>
                </ScenarioFooter>
              </ScenarioCard>
            );
          })}

        {!loading && !error && scenarios.length === 0 && (
          <MutedText>
            No incident scenarios are currently available.
          </MutedText>
        )}
      </section>

      <Workflow>
        <SectionHeading>
          <h2>Investigation workflow</h2>
        </SectionHeading>

        <WorkflowGrid>
          {steps.map((step, index) => (
            <WorkflowStep key={step.title}>
              <StepNumber>
                {String(index + 1).padStart(2, "0")}
              </StepNumber>

              <div>
                <StepTitle>{step.title}</StepTitle>
                <MutedText>{step.description}</MutedText>
              </div>
            </WorkflowStep>
          ))}
        </WorkflowGrid>
      </Workflow>
    </Page>
  );
}
