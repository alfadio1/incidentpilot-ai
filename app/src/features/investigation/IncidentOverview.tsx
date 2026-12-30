
import {
  Activity,
  AlertTriangle,
  Clock3,
  Database,
  MessagesSquare,
  Lightbulb,
} from "lucide-react";

import styled from "styled-components";

import {
  Badge,
  Card,
} from "../../components/ui/primitives";

import {
  MAX_AI_INTERACTIONS,
  MAX_HINTS,
  type Scenario,
  type SessionProgress,
} from "../../types/incident";

interface IncidentOverviewProps {
  scenario: Scenario;
  progress: SessionProgress;
  aiRemaining: number;
  hintsRemaining: number;
}

const Container = styled.section`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

const Heading = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    flex-direction: column;
  }
`;

const Eyebrow = styled.div`
  color: ${({ theme }) => theme.colors.accent};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1.5px;
  text-transform: uppercase;
`;

const Title = styled.h1`
  margin-top: 8px;
  font-size: clamp(22px, 3vw, 30px);
  line-height: 1.3;
  font-weight: 600;
  letter-spacing: -0.8px;
`;

const Metadata = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 10px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 12px;
`;

const Identifier = styled.span`
  font-family: ${({ theme }) =>
    theme.typography.monoFamily};
  font-size: 11px;
  overflow-wrap: anywhere;
`;

const Time = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

const AlertBanner = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 18px;

  color: ${({ theme }) => theme.colors.critical};
  background: ${({ theme }) =>
    theme.colors.criticalBackground};

  border: 1px solid ${({ theme }) =>
    theme.colors.border};

  border-left: 3px solid ${({ theme }) =>
    theme.colors.critical};

  border-radius: ${({ theme }) => theme.radius.md};

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const AlertTitle = styled.div`
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 3px;
`;

const AlertText = styled.p`
  font-size: 13px;
  line-height: 1.7;
`;

const MetricsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.desktop}) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 420px) {
    grid-template-columns: 1fr;
  }
`;

const MetricCard = styled(Card)`
  padding: 17px 18px;
`;

const MetricLabel = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 12px;

  svg {
    color: ${({ theme }) => theme.colors.accent};
    flex-shrink: 0;
  }
`;

const MetricValue = styled.div`
  margin-top: 10px;

  font-size: 25px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.7px;

  span {
    color: ${({ theme }) => theme.colors.textMuted};
    font-size: 15px;
    font-weight: 400;
  }
`;

const Track = styled.div`
  height: 4px;
  margin-top: 12px;
  overflow: hidden;

  background: ${({ theme }) => theme.colors.border};
  border-radius: 3px;
`;

const Fill = styled.div<{
  $percentage: number;
}>`
  width: ${({ $percentage }) =>
    Math.max(0, Math.min(100, $percentage))}%;
  height: 100%;

  background: ${({ theme }) => theme.colors.accent};
  border-radius: 3px;
  transition: width 200ms ease;
`;

const MetricCaption = styled.div`
  margin-top: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
`;

export function IncidentOverview({
  scenario,
  progress,
  aiRemaining,
  hintsRemaining,
}: IncidentOverviewProps) {
  const completed = progress.status === "completed";

  const statusLabel = completed
    ? "Completed"
    : progress.status === "evaluating"
      ? "Evaluating"
      : "Active investigation";

  const inspectedCount = progress.inspected.length;

  return (
    <Container>
      <Heading>
        <div>
          <Eyebrow>Incident investigation</Eyebrow>

          <Title>{scenario.title}</Title>

          <Metadata>
            <Identifier>{scenario.id}</Identifier>

            <Time>
              <Clock3 size={13} />
              Started{" "}
              {new Date(progress.startedAt)
                .toLocaleString()}
            </Time>
          </Metadata>
        </div>

        <Badge
          $tone={completed ? "success" : "warning"}
        >
          <Activity size={12} />
          {statusLabel}
        </Badge>
      </Heading>

      <AlertBanner>
        <AlertTriangle size={19} />

        <div>
          <AlertTitle>Production incident alert</AlertTitle>
          <AlertText>{scenario.alert}</AlertText>
        </div>
      </AlertBanner>

      <MetricsGrid>
        <MetricCard>
          <MetricLabel>
            <Database size={15} />
            Evidence inspected
          </MetricLabel>

          <MetricValue>
            {inspectedCount}
            <span> / 3</span>
          </MetricValue>

          <Track>
            <Fill $percentage={inspectedCount / 3 * 100} />
          </Track>

          <MetricCaption>
            Evidence categories explored
          </MetricCaption>
        </MetricCard>

        <MetricCard>
          <MetricLabel>
            <MessagesSquare size={15} />
            AI interactions
          </MetricLabel>

          <MetricValue>
            {aiRemaining}
            <span> / {MAX_AI_INTERACTIONS}</span>
          </MetricValue>

          <Track>
            <Fill
              $percentage={
                aiRemaining / MAX_AI_INTERACTIONS * 100
              }
            />
          </Track>

          <MetricCaption>
            Interactions remaining
          </MetricCaption>
        </MetricCard>

        <MetricCard>
          <MetricLabel>
            <Lightbulb size={15} />
            Available hints
          </MetricLabel>

          <MetricValue>
            {hintsRemaining}
            <span> / {MAX_HINTS}</span>
          </MetricValue>

          <Track>
            <Fill
              $percentage={
                hintsRemaining / MAX_HINTS * 100
              }
            />
          </Track>

          <MetricCaption>
            Optional investigation assistance
          </MetricCaption>
        </MetricCard>

        <MetricCard>
          <MetricLabel>
            <Activity size={15} />
            Investigation status
          </MetricLabel>

          <MetricValue>
            {completed
              ? "Complete"
              : progress.status === "evaluating"
                ? "Evaluating"
                : "Active"}
          </MetricValue>

          <MetricCaption>
            {completed
              ? "Diagnosis evaluated"
              : "Incident response simulation"}
          </MetricCaption>
        </MetricCard>
      </MetricsGrid>
    </Container>
  );
}
