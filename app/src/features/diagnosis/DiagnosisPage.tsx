import {
  useRef,
  useState,
  type FormEvent,
} from "react";

import {
  ArrowLeft,
  ArrowRight,
  ClipboardCheck,
  Database,
  Lightbulb,
  MessagesSquare,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";

import styled from "styled-components";

import {
  Button,
  Card,
  CardHeader,
  CardBody,
  SectionTitle,
  MutedText,
  TextArea,
  Spinner,
  ErrorNotice,
} from "../../components/ui/primitives";

import { incidentApi } from "../../api/client";

import type {
  Scenario,
  SessionProgress,
} from "../../types/incident";

interface DiagnosisPageProps {
  scenario: Scenario;
  progress: SessionProgress;
  onBack: () => void;
  onComplete: (progress: SessionProgress) => void;
  onProgressChange: (progress: SessionProgress) => void;
}

const MAX_LENGTH = 2000;
const MAX_ATTEMPTS = 3;

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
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

const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.8fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    grid-template-columns: 1fr;
  }
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const Label = styled.label`
  font-size: 14px;
  font-weight: 600;
`;

const Description = styled.p`
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;
  line-height: 1.8;
`;

const DiagnosisInput = styled(TextArea)`
  min-height: 180px;
  font-size: 13px;
  line-height: 1.8;
  resize: vertical;
`;

const Counter = styled.div`
  text-align: right;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
  font-variant-numeric: tabular-nums;
`;

const Sidebar = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

const SummaryRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 0;

  & + & {
    border-top: 1px solid
      ${({ theme }) => theme.colors.border};
  }
`;

const SummaryLabel = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;

  svg {
    color: ${({ theme }) => theme.colors.accent};
  }
`;

const SummaryValue = styled.span`
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
`;

const RubricRow = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  font-size: 13px;

  & + & {
    border-top: 1px solid
      ${({ theme }) => theme.colors.border};
  }

  span:last-child {
    color: ${({ theme }) => theme.colors.accent};
    font-weight: 600;
  }
`;

const Notice = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;

  background: ${({ theme }) =>
    theme.colors.warningBackground};

  border-left: 2px solid
    ${({ theme }) => theme.colors.warning};

  border-radius: 4px;
  font-size: 12px;
  line-height: 1.8;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
    color: ${({ theme }) => theme.colors.warning};
  }
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;

  padding-top: 18px;

  border-top: 1px solid
    ${({ theme }) => theme.colors.border};
`;

const LoadingNotice = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;

  background: ${({ theme }) => theme.colors.accentMuted};
  border-radius: ${({ theme }) => theme.radius.md};

  font-size: 13px;
  line-height: 1.7;
`;

const HeaderTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;

  svg {
    color: ${({ theme }) => theme.colors.accent};
  }
`;

export function DiagnosisPage({
  scenario,
  progress,
  onBack,
  onComplete,
  onProgressChange,
}: DiagnosisPageProps) {
  const [rootCause, setRootCause] = useState(
    progress.diagnosis?.rootCause ?? "",
  );

  const [mitigation, setMitigation] = useState(
    progress.diagnosis?.mitigation ?? "",
  );

  const [submitting, setSubmitting] = useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [stateUnknown, setStateUnknown] =
    useState(false);

  const requestLock = useRef(false);

  const attemptsRemaining = Math.max(
    0,
    MAX_ATTEMPTS - progress.evaluationAttempts,
  );

  const canSubmit =
    rootCause.trim().length > 0 &&
    mitigation.trim().length > 0 &&
    attemptsRemaining > 0 &&
    progress.status === "active" &&
    !submitting &&
    !stateUnknown;

  // Recover the authoritative state after an interrupted request.
  async function refreshSession() {
    if (requestLock.current) return;

    requestLock.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const response =
        await incidentApi.getCurrentSession();

      onProgressChange(response.progress);
      setStateUnknown(false);

      if (response.progress.status === "completed") {
        onComplete(response.progress);
      }
    } catch {
      setStateUnknown(true);

      setError(
        "Unable to synchronize the investigation. Please retry.",
      );
    } finally {
      requestLock.current = false;
      setSubmitting(false);
    }
  }

  // Submit the diagnosis once and reconcile failures.
  async function submit(event: FormEvent) {
    event.preventDefault();

    if (!canSubmit || requestLock.current) return;

    requestLock.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const response =
        await incidentApi.submitDiagnosis({
          rootCause: rootCause.trim(),
          mitigation: mitigation.trim(),
        });

      onComplete(response.progress);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to evaluate your diagnosis.",
      );

      try {
        const response =
          await incidentApi.getCurrentSession();

        onProgressChange(response.progress);
        setStateUnknown(false);

        if (response.progress.status === "completed") {
          onComplete(response.progress);
        }
      } catch {
        setStateUnknown(true);
      }
    } finally {
      requestLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <Page>
      <div>
        <Button
          $variant="ghost"
          disabled={submitting}
          onClick={onBack}
        >
          <ArrowLeft size={15} />
          Back to investigation
        </Button>
      </div>

      <div>
        <Eyebrow>Incident assessment</Eyebrow>
        <Title>Submit your diagnosis</Title>
        <MutedText>{scenario.title}</MutedText>
      </div>

      {error && (
        <ErrorNotice>
          {error}
        </ErrorNotice>
      )}

      {(stateUnknown ||
        progress.status === "evaluating") &&
        !submitting && (
          <div>
            <Button
              $variant="secondary"
              onClick={() => void refreshSession()}
            >
              Refresh evaluation status
            </Button>
          </div>
        )}

      <Layout>
        <Card>
          <CardHeader>
            <HeaderTitle>
              <ClipboardCheck size={18} />
              <SectionTitle>
                Incident report
              </SectionTitle>
            </HeaderTitle>

            <MutedText>Final submission</MutedText>
          </CardHeader>

          <CardBody>
            <Form
              onSubmit={(event) => void submit(event)}
            >
              <Field>
                <Label htmlFor="root-cause">
                  01 — Root cause analysis
                </Label>

                <Description>
                  Explain what caused the incident.
                  Reference the operational evidence
                  supporting your conclusion.
                </Description>

                <DiagnosisInput
                  id="root-cause"
                  name="rootCause"
                  value={rootCause}
                  maxLength={MAX_LENGTH}
                  required
                  disabled={submitting}
                  placeholder="Describe the underlying failure, its trigger, and the supporting evidence..."
                  onChange={(event) =>
                    setRootCause(event.target.value)
                  }
                />

                <Counter>
                  {rootCause.length}/{MAX_LENGTH}
                </Counter>
              </Field>

              <Field>
                <Label htmlFor="mitigation">
                  02 — Mitigation and recovery
                </Label>

                <Description>
                  Describe your immediate containment
                  strategy, corrective actions and
                  how you would verify recovery.
                </Description>

                <DiagnosisInput
                  id="mitigation"
                  name="mitigation"
                  value={mitigation}
                  maxLength={MAX_LENGTH}
                  required
                  disabled={submitting}
                  placeholder="Describe how you would contain the incident, resolve the failure, and verify service recovery..."
                  onChange={(event) =>
                    setMitigation(event.target.value)
                  }
                />

                <Counter>
                  {mitigation.length}/{MAX_LENGTH}
                </Counter>
              </Field>

              <Notice>
                <AlertTriangle size={16} />

                <span>
                  A successful evaluation completes this
                  investigation. Your diagnosis cannot be
                  changed afterward.
                </span>
              </Notice>

              {attemptsRemaining === 0 && (
                <ErrorNotice>
                  Evaluation attempt limit reached.
                </ErrorNotice>
              )}

              {submitting && (
                <LoadingNotice role="status">
                  <Spinner />
                  Evaluating your incident report.
                  This may take a moment.
                </LoadingNotice>
              )}

              <Actions>
                <MutedText>
                  {attemptsRemaining}/{MAX_ATTEMPTS}{" "}
                  evaluation attempts remaining
                </MutedText>

                <Button
                  type="submit"
                  disabled={!canSubmit}
                >
                  {submitting ? (
                    <Spinner />
                  ) : (
                    <ShieldCheck size={16} />
                  )}

                  {submitting
                    ? "Evaluating..."
                    : "Submit for evaluation"}

                  {!submitting && (
                    <ArrowRight size={15} />
                  )}
                </Button>
              </Actions>
            </Form>
          </CardBody>
        </Card>

        <Sidebar>
          <Card>
            <CardHeader>
              <SectionTitle>
                Investigation summary
              </SectionTitle>
            </CardHeader>

            <CardBody>
              <SummaryRow>
                <SummaryLabel>
                  <Database size={15} />
                  Evidence inspected
                </SummaryLabel>

                <SummaryValue>
                  {progress.inspected.length}/3
                </SummaryValue>
              </SummaryRow>

              <SummaryRow>
                <SummaryLabel>
                  <Lightbulb size={15} />
                  Hints used
                </SummaryLabel>

                <SummaryValue>
                  {progress.hintsUsed}/2
                </SummaryValue>
              </SummaryRow>

              <SummaryRow>
                <SummaryLabel>
                  <MessagesSquare size={15} />
                  AI attempts used
                </SummaryLabel>

                <SummaryValue>
                  {progress.aiAttempts}/15
                </SummaryValue>
              </SummaryRow>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <SectionTitle>
                Evaluation criteria
              </SectionTitle>
            </CardHeader>

            <CardBody>
              <RubricRow>
                <span>Root cause analysis</span>
                <span>40 pts</span>
              </RubricRow>

              <RubricRow>
                <span>Evidence exploration</span>
                <span>20 pts</span>
              </RubricRow>

              <RubricRow>
                <span>Mitigation strategy</span>
                <span>25 pts</span>
              </RubricRow>

              <RubricRow>
                <span>Independence</span>
                <span>15 pts</span>
              </RubricRow>

              <RubricRow>
                <strong>Total</strong>
                <strong>100 pts</strong>
              </RubricRow>

              <MutedText>
                Root cause and mitigation are AI-assessed.
                Evidence and independence scores are
                calculated by the system.
              </MutedText>
            </CardBody>
          </Card>
        </Sidebar>
      </Layout>
    </Page>
  );
}