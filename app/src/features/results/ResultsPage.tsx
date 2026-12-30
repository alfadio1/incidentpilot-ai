import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Target,
  Database,
  ShieldCheck,
  Lightbulb,
  Activity,
  Info,
} from "lucide-react";

import styled from "styled-components";

import {
  Button,
  Card,
  CardHeader,
  CardBody,
  SectionTitle,
  MutedText,
  Badge,
} from "../../components/ui/primitives";

import type {
  Scenario,
  SessionProgress,
  InvestigationResult,
} from "../../types/incident";

interface ResultsPageProps {
  scenario: Scenario;
  progress: SessionProgress;
  result: InvestigationResult;
  onReview: () => void;
  onLibrary: () => void;
}

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

const Heading = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 16px;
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
  font-size: clamp(24px, 3vw, 30px);
  font-weight: 600;
  letter-spacing: -0.8px;
`;

const Overview = styled.div`
  display: grid;
  grid-template-columns: minmax(240px, 1fr) minmax(0, 2fr);
  gap: 20px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    grid-template-columns: 1fr;
  }
`;

const ScoreCard = styled(Card)`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  padding: 30px 20px;
`;

const ScoreRing = styled.div`
  position: relative;
  width: 184px;
  height: 184px;

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
`;

const RingTrack = styled.circle`
  fill: none;
  stroke: ${({ theme }) => theme.colors.border};
  stroke-width: 8;
`;

const RingFill = styled.circle`
  fill: none;
  stroke: ${({ theme }) => theme.colors.accent};
  stroke-width: 8;
  stroke-linecap: round;
`;

const ScoreCenter = styled.div`
  position: absolute;
  inset: 0;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
`;

const ScoreValue = styled.div`
  font-size: 52px;
  font-weight: 600;
  letter-spacing: -2px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
`;

const ScoreMaximum = styled.div`
  margin-top: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 13px;
`;

const ScoreLabel = styled.h2`
  font-size: 17px;
  font-weight: 600;
`;

const Breakdown = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

const BreakdownTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
`;

const BreakdownLabel = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;

  svg {
    color: ${({ theme }) => theme.colors.accent};
  }
`;

const BreakdownValue = styled.div`
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  span {
    color: ${({ theme }) => theme.colors.textMuted};
    font-weight: 400;
  }
`;

const Track = styled.div`
  height: 7px;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.border};
  border-radius: 4px;
`;

const Fill = styled.div<{
  $percentage: number;
}>`
  width: ${({ $percentage }) => $percentage}%;
  height: 100%;
  background: ${({ theme }) => theme.colors.accent};
  border-radius: 4px;
`;

const SourceLabel = styled.div`
  margin-top: 7px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 10px;
`;

const HeaderTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;

  svg {
    color: ${({ theme }) => theme.colors.accent};
  }
`;

const Content = styled.p`
  color: ${({ theme }) => theme.colors.text};
  font-size: 13px;
  line-height: 1.9;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

const ComparisonGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    grid-template-columns: 1fr;
  }
`;

const ComparisonColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const ComparisonLabel = styled.div`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1px;
  text-transform: uppercase;
`;

const ComparisonBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;

  padding: 16px;

  background: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
`;

const ReferenceBlock = styled(ComparisonBlock)`
  border-left: 2px solid
    ${({ theme }) => theme.colors.success};
`;

const BlockTitle = styled.h3`
  font-size: 13px;
  font-weight: 600;
`;

const Disclaimer = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
  line-height: 1.8;

  svg {
    flex-shrink: 0;
    margin-top: 3px;
  }
`;

const Actions = styled.div`
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
`;

function CircularScore({ score }: { score: number }) {
  const radius = 80;
  const circumference = 2 * Math.PI * radius;
  const percentage = Math.max(0, Math.min(100, score));

  return (
    <ScoreRing
      role="img"
      aria-label={`Investigation score: ${score} out of 100`}
    >
      <svg viewBox="0 0 184 184" aria-hidden="true">
        <RingTrack cx="92" cy="92" r={radius} />

        <RingFill
          cx="92"
          cy="92"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={
            circumference * (1 - percentage / 100)
          }
          transform="rotate(-90 92 92)"
        />
      </svg>

      <ScoreCenter>
        <ScoreValue>{score}</ScoreValue>
        <ScoreMaximum>out of 100</ScoreMaximum>
      </ScoreCenter>
    </ScoreRing>
  );
}

export function ResultsPage({
  scenario,
  progress,
  result,
  onReview,
  onLibrary,
}: ResultsPageProps) {
  const breakdown = [
    {
      label: "Root cause analysis",
      score: result.breakdown.rootCause,
      maximum: 40,
      icon: Target,
      source: "AI-assessed",
    },
    {
      label: "Evidence exploration",
      score: result.breakdown.evidence,
      maximum: 20,
      icon: Database,
      source: "System-calculated",
    },
    {
      label: "Mitigation strategy",
      score: result.breakdown.mitigation,
      maximum: 25,
      icon: ShieldCheck,
      source: "AI-assessed",
    },
    {
      label: "Independence",
      score: result.breakdown.independence,
      maximum: 15,
      icon: Lightbulb,
      source: "System-calculated",
    },
  ];

  return (
    <Page>
      <Heading>
        <div>
          <Eyebrow>Investigation report</Eyebrow>
          <Title>Incident assessment results</Title>
          <MutedText>{scenario.title}</MutedText>
        </div>

        <Badge $tone="success">
          <CheckCircle2 size={13} />
          Completed
        </Badge>
      </Heading>

      <Overview>
        <ScoreCard>
          <CircularScore score={result.score} />

          <ScoreLabel>Investigation score</ScoreLabel>

          <MutedText>
            Completed{" "}
            {new Date(result.completedAt).toLocaleString()}
          </MutedText>
        </ScoreCard>

        <Card>
          <CardHeader>
            <HeaderTitle>
              <Activity size={18} />
              <SectionTitle>Score breakdown</SectionTitle>
            </HeaderTitle>

            <MutedText>100 points possible</MutedText>
          </CardHeader>

          <CardBody>
            <Breakdown>
              {breakdown.map((item) => {
                const percentage = Math.max(
                  0,
                  Math.min(
                    100,
                    item.score / item.maximum * 100,
                  ),
                );

                return (
                  <div key={item.label}>
                    <BreakdownTop>
                      <BreakdownLabel>
                        <item.icon size={16} />
                        {item.label}
                      </BreakdownLabel>

                      <BreakdownValue>
                        {item.score}
                        <span> / {item.maximum}</span>
                      </BreakdownValue>
                    </BreakdownTop>

                    <Track
                      role="meter"
                      aria-label={item.label}
                      aria-valuemin={0}
                      aria-valuemax={item.maximum}
                      aria-valuenow={item.score}
                    >
                      <Fill $percentage={percentage} />
                    </Track>

                    <SourceLabel>
                      {item.source}
                    </SourceLabel>
                  </div>
                );
              })}
            </Breakdown>
          </CardBody>
        </Card>
      </Overview>

      <Card>
        <CardHeader>
          <HeaderTitle>
            <ClipboardCheck size={18} />
            <SectionTitle>AI evaluation feedback</SectionTitle>
          </HeaderTitle>
        </CardHeader>

        <CardBody>
          <Content>{result.feedback}</Content>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <SectionTitle>Diagnosis comparison</SectionTitle>
        </CardHeader>

        <CardBody>
          <ComparisonGrid>
            <ComparisonColumn>
              <ComparisonLabel>
                Your submission
              </ComparisonLabel>

              <ComparisonBlock>
                <BlockTitle>Root cause</BlockTitle>

                <Content>
                  {progress.diagnosis?.rootCause ??
                    "Submission unavailable."}
                </Content>
              </ComparisonBlock>

              <ComparisonBlock>
                <BlockTitle>Mitigation strategy</BlockTitle>

                <Content>
                  {progress.diagnosis?.mitigation ??
                    "Submission unavailable."}
                </Content>
              </ComparisonBlock>
            </ComparisonColumn>

            <ComparisonColumn>
              <ComparisonLabel>
                Reference resolution
              </ComparisonLabel>

              <ReferenceBlock>
                <BlockTitle>Actual root cause</BlockTitle>
                <Content>{result.actualRootCause}</Content>
              </ReferenceBlock>

              <ReferenceBlock>
                <BlockTitle>Recommended action</BlockTitle>
                <Content>{result.recommendedAction}</Content>
              </ReferenceBlock>
            </ComparisonColumn>
          </ComparisonGrid>
        </CardBody>
      </Card>

      <Disclaimer>
        <Info size={14} />
        <span>
          This assessment is intended for educational
          simulation. AI-generated scores and feedback
          may be inaccurate and should be reviewed
          against the reference resolution.
        </span>
      </Disclaimer>

      <Actions>
        <Button $variant="secondary" onClick={onReview}>
          <ArrowLeft size={15} />
          Review investigation
        </Button>

        <Button onClick={onLibrary}>
          Incident library
          <ArrowRight size={15} />
        </Button>
      </Actions>
    </Page>
  );
}