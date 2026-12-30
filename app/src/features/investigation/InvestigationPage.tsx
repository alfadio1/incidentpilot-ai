
import {
  ArrowRight,
  ShieldCheck,
  ClipboardCheck,
  RefreshCw,
  X,
} from "lucide-react";

import styled from "styled-components";

import {
  Button,
  Card,
  ErrorNotice,
  MutedText,
  Spinner,
  StatusDot,
} from "../../components/ui/primitives";

import { useInvestigation } from "../../hooks/useInvestigation";

import { IncidentOverview } from "./IncidentOverview";
import { EvidencePanel } from "./EvidencePanel";
import { HintPanel } from "./HintPanel";

import { ChatPanel } from "../chat/ChatPanel";

import type {
  Scenario,
  SessionProgress,
} from "../../types/incident";

interface InvestigationPageProps {
  scenario: Scenario;
  progress: SessionProgress;
  onProgressChange: (progress: SessionProgress) => void;
  onDiagnosis: () => void;
  onResults: () => void;
}

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

const Workspace = styled.div`
  display: grid;
  grid-template-columns:
    minmax(0, 1.25fr)
    minmax(0, 1fr);

  align-items: start;
  gap: 20px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const EvidenceColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
`;

const ChatColumn = styled.div`
  position: sticky;
  top: 80px;
  min-width: 0;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    position: static;
  }
`;

const ErrorRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    flex-wrap: wrap;
  }
`;

const ErrorActions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const LoadingCard = styled(Card)`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 200px;
`;

const Footer = styled(Card)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;

  padding: 18px 20px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    flex-direction: column;
    align-items: stretch;
  }
`;

const FooterContent = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const FooterIcon = styled.div`
  display: grid;
  place-items: center;

  width: 38px;
  height: 38px;
  flex-shrink: 0;

  background: ${({ theme }) => theme.colors.accentMuted};
  color: ${({ theme }) => theme.colors.accent};

  border-radius: 6px;
`;

const FooterTitle = styled.h3`
  font-size: 14px;
  font-weight: 600;
`;

const SaveStatus = styled.div`
  display: flex;
  align-items: center;
  gap: 7px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
`;

export function InvestigationPage({
  scenario,
  progress,
  onProgressChange,
  onDiagnosis,
  onResults,
}: InvestigationPageProps) {
  const investigation = useInvestigation({
    progress,
    onProgressChange,
  });

  const disabled =
    investigation.busy || !investigation.restored;

  const completed = progress.status === "completed";

  return (
    <Page>
      <IncidentOverview
        scenario={scenario}
        progress={progress}
        aiRemaining={investigation.aiRemaining}
        hintsRemaining={investigation.hintsRemaining}
      />

      {investigation.error && (
        <ErrorNotice>
          <ErrorRow>
            <span>{investigation.error}</span>

            <ErrorActions>
              <Button
                $variant="secondary"
                disabled={investigation.busy}
                onClick={() => void investigation.restore()}
              >
                <RefreshCw size={14} />
                Refresh session
              </Button>

              {investigation.restored && (
                <Button
                  $variant="ghost"
                  aria-label="Dismiss error"
                  onClick={investigation.clearError}
                >
                  <X size={16} />
                </Button>
              )}
            </ErrorActions>
          </ErrorRow>
        </ErrorNotice>
      )}

      {!investigation.restored ? (
        <LoadingCard>
          {investigation.busy ? (
            <>
              <Spinner />
              <MutedText>
                Restoring investigation workspace...
              </MutedText>
            </>
          ) : (
            <Button
              $variant="secondary"
              onClick={() => void investigation.restore()}
            >
              <RefreshCw size={15} />
              Retry workspace restoration
            </Button>
          )}
        </LoadingCard>
      ) : (
        <>
          <Workspace>
            <EvidenceColumn>
              <EvidencePanel
                evidence={investigation.evidence}
                inspected={progress.inspected}
                busy={disabled}
                loading={
                  investigation.operation === "evidence"
                }
                active={investigation.active}
                onInspect={investigation.inspectEvidence}
              />

              <HintPanel
                hints={investigation.hints}
                remaining={investigation.hintsRemaining}
                busy={disabled}
                requesting={
                  investigation.operation === "hint"
                }
                active={investigation.active}
                onRequest={investigation.requestHint}
              />
            </EvidenceColumn>

            <ChatColumn>
              <ChatPanel
                messages={progress.messages}
                pendingMessage={investigation.pendingMessage}
                inspected={progress.inspected}
                remaining={investigation.aiRemaining}
                busy={disabled}
                sending={investigation.operation === "chat"}
                active={investigation.active}
                onSend={investigation.sendMessage}
              />
            </ChatColumn>
          </Workspace>

          <Footer>
            <FooterContent>
              <FooterIcon>
                <ClipboardCheck size={20} />
              </FooterIcon>

              <div>
                <FooterTitle>
                  {completed
                    ? "Investigation completed"
                    : "Ready to submit your diagnosis?"}
                </FooterTitle>

                <MutedText>
                  {completed
                    ? "Review your evaluation and feedback."
                    : "Explain the root cause and recommend a mitigation strategy."}
                </MutedText>
              </div>
            </FooterContent>

            <Button
              disabled={
                disabled ||
                (!completed && !investigation.active)
              }
              onClick={
                completed ? onResults : onDiagnosis
              }
            >
              {completed
                ? "View results"
                : "Submit diagnosis"}

              <ArrowRight size={15} />
            </Button>
          </Footer>

          <SaveStatus>
            {investigation.busy ? (
              <>
                <Spinner />
                Synchronizing investigation...
              </>
            ) : investigation.error ? (
              "Last known session state displayed"
            ) : (
              <>
                <StatusDot />
                <ShieldCheck size={13} />
                Investigation progress synchronized
              </>
            )}
          </SaveStatus>
        </>
      )}
    </Page>
  );
}
