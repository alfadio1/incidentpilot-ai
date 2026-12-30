
import { useState } from "react";

import {
  Activity,
  Terminal,
  GitBranch,
  CheckCircle2,
  Search,
  LockKeyhole,
  ArrowRight,
} from "lucide-react";

import styled from "styled-components";

import {
  Button,
  Card,
  CardHeader,
  CardBody,
  SectionTitle,
  MutedText,
  Spinner,
} from "../../components/ui/primitives";

import type {
  EvidenceCategory,
  RevealedEvidence,
} from "../../types/incident";

interface EvidencePanelProps {
  evidence: RevealedEvidence;
  inspected: EvidenceCategory[];
  busy: boolean;
  loading: boolean;
  active: boolean;
  onInspect: (category: EvidenceCategory) => Promise<boolean>;
}

const categories = [
  {
    id: "metrics" as const,
    label: "Metrics",
    icon: Activity,
    description:
      "Inspect resource utilization, request volume and service performance.",
  },
  {
    id: "logs" as const,
    label: "Logs",
    icon: Terminal,
    description:
      "Review application errors, warnings and operational events.",
  },
  {
    id: "changes" as const,
    label: "Changes",
    icon: GitBranch,
    description:
      "Examine recent deployments and configuration changes.",
  },
];

const Panel = styled(Card)`
  overflow: hidden;
`;

const HeaderTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;

  svg {
    color: ${({ theme }) => theme.colors.accent};
  }
`;

const Tabs = styled.div`
  display: flex;
  border-bottom: 1px solid
    ${({ theme }) => theme.colors.border};
`;

const Tab = styled.button<{
  $selected: boolean;
}>`
  position: relative;

  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;

  padding: 14px 8px;

  border: 0;
  background: transparent;

  color: ${({ theme, $selected }) =>
    $selected
      ? theme.colors.accent
      : theme.colors.textSecondary};

  font-size: 13px;
  font-weight: 500;

  &::after {
    content: "";
    position: absolute;
    inset: auto 0 0;
    height: 2px;

    background: ${({ theme, $selected }) =>
      $selected
        ? theme.colors.accent
        : "transparent"};
  }

  &:hover {
    background: ${({ theme }) =>
      theme.colors.surfaceHover};
  }

  svg {
    flex-shrink: 0;
  }
`;

const InspectedIcon = styled(CheckCircle2)`
  color: ${({ theme }) => theme.colors.success};
`;

const EmptyState = styled.div`
  min-height: 310px;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;

  padding: 24px 12px;
  text-align: center;

  p {
    max-width: 320px;
  }
`;

const EmptyIcon = styled.div`
  display: grid;
  place-items: center;

  width: 54px;
  height: 54px;

  background: ${({ theme }) => theme.colors.surfaceRaised};
  color: ${({ theme }) => theme.colors.accent};

  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 8px;
`;

const EmptyTitle = styled.h3`
  font-size: 16px;
  font-weight: 600;
`;

const EvidenceList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Metric = styled.div`
  padding: 15px;

  background: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
`;

const MetricTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const MetricName = styled.div`
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;
`;

const MetricNumber = styled.div`
  font-size: 21px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

const MetricTrack = styled.div`
  height: 6px;
  margin-top: 12px;

  background: ${({ theme }) => theme.colors.border};
  border-radius: 3px;
  overflow: hidden;
`;

const MetricFill = styled.div<{
  $percentage: number;
  $exhausted: boolean;
}>`
  height: 100%;
  width: ${({ $percentage }) =>
    Math.max(0, Math.min(100, $percentage))}%;

  background: ${({ theme, $exhausted }) =>
    $exhausted
      ? theme.colors.critical
      : theme.colors.accent};

  border-radius: 3px;
`;

const Observation = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 9px;

  padding: 12px 14px;

  background: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};

  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 13px;
`;

const ObservationDot = styled.span`
  width: 6px;
  height: 6px;
  margin-top: 7px;
  flex-shrink: 0;

  background: ${({ theme }) => theme.colors.accent};
  border-radius: 50%;
`;

const LogContainer = styled.div`
  overflow: hidden;

  background: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};

  font-family: ${({ theme }) => theme.typography.monoFamily};
  font-size: 12px;
`;

const LogHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;

  color: ${({ theme }) => theme.colors.textMuted};
  background: ${({ theme }) => theme.colors.sidebar};

  border-bottom: 1px solid
    ${({ theme }) => theme.colors.border};
`;

const LogEntry = styled.div`
  padding: 14px;

  & + & {
    border-top: 1px solid
      ${({ theme }) => theme.colors.border};
  }
`;

const LogMetadata = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
`;

const LogLevel = styled.span<{
  $level: string;
}>`
  color: ${({ theme, $level }) =>
    $level === "ERROR"
      ? theme.colors.critical
      : $level === "WARN"
        ? theme.colors.warning
        : theme.colors.info};

  font-weight: 600;
`;

const LogMessage = styled.div`
  color: ${({ theme }) => theme.colors.text};
  line-height: 1.8;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
`;

const Timeline = styled.div`
  padding: 8px 4px;
`;

const TimelineEntry = styled.div`
  position: relative;
  margin-left: 8px;
  padding: 0 0 24px 24px;

  border-left: 1px solid
    ${({ theme }) => theme.colors.borderStrong};

  &:last-child {
    padding-bottom: 8px;
    border-left-color: transparent;
  }

  &::before {
    content: "";
    position: absolute;
    left: -5px;
    top: 6px;

    width: 9px;
    height: 9px;

    border-radius: 50%;
    background: ${({ theme }) => theme.colors.accent};
  }
`;

const TimelineTime = styled.div`
  margin-bottom: 6px;
  color: ${({ theme }) => theme.colors.accent};

  font-family: ${({ theme }) => theme.typography.monoFamily};
  font-size: 11px;
`;

const TimelineMessage = styled.div`
  font-size: 13px;
  line-height: 1.8;
`;

const PanelFooter = styled.div`
  padding: 12px 20px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;

  border-top: 1px solid
    ${({ theme }) => theme.colors.border};
`;

function MetricEvidence({ items }: { items: string[] }) {
  return (
    <EvidenceList>
      {items.map((item, index) => {
        // Recognize a numeric utilization ratio.
        const ratio = item.match(
          /^(.+?):\s*(\d+)\s*\/\s*(\d+)$/,
        );

        if (ratio && Number(ratio[3]) > 0) {
          const percentage =
            Number(ratio[2]) / Number(ratio[3]) * 100;

          return (
            <Metric key={index}>
              <MetricTop>
                <MetricName>{ratio[1]}</MetricName>

                <MetricNumber>
                  {ratio[2]} / {ratio[3]}
                </MetricNumber>
              </MetricTop>

              <MetricTrack
                role="meter"
                aria-label={ratio[1]}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, percentage)}
              >
                <MetricFill
                  $percentage={percentage}
                  $exhausted={percentage >= 100}
                />
              </MetricTrack>
            </Metric>
          );
        }

        // Recognize percentage-based observations.
        const percent = item.match(
          /^(.+?):\s*(\d+(?:\.\d+)?)%$/,
        );

        if (percent) {
          const value = Number(percent[2]);

          return (
            <Metric key={index}>
              <MetricTop>
                <MetricName>{percent[1]}</MetricName>
                <MetricNumber>{value}%</MetricNumber>
              </MetricTop>

              <MetricTrack
                role="meter"
                aria-label={percent[1]}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, value)}
              >
                <MetricFill
                  $percentage={value}
                  $exhausted={false}
                />
              </MetricTrack>
            </Metric>
          );
        }

        // Recognize a simple numerical measurement.
        const numeric = item.match(
          /^(.+?):\s*(\d+(?:\.\d+)?)$/,
        );

        if (numeric) {
          return (
            <Metric key={index}>
              <MetricTop>
                <MetricName>{numeric[1]}</MetricName>
                <MetricNumber>{numeric[2]}</MetricNumber>
              </MetricTop>
            </Metric>
          );
        }

        // Preserve observations that have no numeric format.
        return (
          <Observation key={index}>
            <ObservationDot />
            {item}
          </Observation>
        );
      })}
    </EvidenceList>
  );
}

function LogEvidence({ items }: { items: string[] }) {
  return (
    <LogContainer>
      <LogHeader>
        <Terminal size={14} />
        Application log stream
      </LogHeader>

      {items.map((item, index) => {
        const parsed = item.match(
          /^(\d{2}:\d{2}:\d{2})\s+(ERROR|WARN|INFO|DEBUG)\s+(.+)$/,
        );

        return (
          <LogEntry key={index}>
            {parsed && (
              <LogMetadata>
                <span>{parsed[1]}</span>
                <LogLevel $level={parsed[2]}>
                  {parsed[2]}
                </LogLevel>
              </LogMetadata>
            )}

            <LogMessage>
              {parsed ? parsed[3] : item}
            </LogMessage>
          </LogEntry>
        );
      })}
    </LogContainer>
  );
}

function ChangeEvidence({ items }: { items: string[] }) {
  return (
    <Timeline>
      {items.map((item, index) => {
        const parsed = item.match(
          /^(\d{2}:\d{2}\s+UTC):\s*(.+)$/,
        );

        return (
          <TimelineEntry key={index}>
            {parsed && (
              <TimelineTime>{parsed[1]}</TimelineTime>
            )}

            <TimelineMessage>
              {parsed ? parsed[2] : item}
            </TimelineMessage>
          </TimelineEntry>
        );
      })}
    </Timeline>
  );
}

export function EvidencePanel({
  evidence,
  inspected,
  busy,
  loading,
  active,
  onInspect,
}: EvidencePanelProps) {
  const [selected, setSelected] =
    useState<EvidenceCategory>("metrics");

  const category = categories.find(
    (item) => item.id === selected,
  )!;

  const items = evidence[selected];

  return (
    <Panel>
      <CardHeader>
        <HeaderTitle>
          <Search size={17} />
          <SectionTitle>Evidence explorer</SectionTitle>
        </HeaderTitle>

        <MutedText>{inspected.length}/3 inspected</MutedText>
      </CardHeader>

      <Tabs aria-label="Evidence categories">
        {categories.map((item) => (
          <Tab
            key={item.id}
            type="button"
            $selected={selected === item.id}
            aria-pressed={selected === item.id}
            onClick={() => setSelected(item.id)}
          >
            <item.icon size={15} />
            {item.label}

            {inspected.includes(item.id) && (
              <InspectedIcon size={12} />
            )}
          </Tab>
        ))}
      </Tabs>

      <CardBody>
        {items ? (
          <>
            {selected === "metrics" && (
              <MetricEvidence items={items} />
            )}

            {selected === "logs" && (
              <LogEvidence items={items} />
            )}

            {selected === "changes" && (
              <ChangeEvidence items={items} />
            )}
          </>
        ) : (
          <EmptyState>
            <EmptyIcon>
              {loading
                ? <Spinner />
                : <category.icon size={25} />}
            </EmptyIcon>

            <EmptyTitle>
              {loading
                ? "Restoring evidence"
                : `${category.label} evidence`}
            </EmptyTitle>

            <MutedText>{category.description}</MutedText>

            <Button
              disabled={busy || !active}
              onClick={() => void onInspect(selected)}
            >
              {busy ? (
                <Spinner />
              ) : (
                <LockKeyhole size={15} />
              )}

              Inspect {category.label.toLowerCase()}

              <ArrowRight size={14} />
            </Button>
          </EmptyState>
        )}
      </CardBody>

      <PanelFooter>
        Simulated operational evidence · Incident snapshot
      </PanelFooter>
    </Panel>
  );
}
