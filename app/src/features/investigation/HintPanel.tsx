
import {
  Lightbulb,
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
  Spinner,
} from "../../components/ui/primitives";

import { MAX_HINTS } from "../../types/incident";

interface HintPanelProps {
  hints: string[];
  remaining: number;
  busy: boolean;
  requesting: boolean;
  active: boolean;
  onRequest: () => Promise<boolean>;
}

const HeaderTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;

  svg {
    color: ${({ theme }) => theme.colors.warning};
  }
`;

const Content = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

const Hint = styled.div`
  padding: 14px;

  background: ${({ theme }) =>
    theme.colors.warningBackground};

  border-left: 2px solid ${({ theme }) =>
    theme.colors.warning};

  border-radius: 4px;
`;

const HintLabel = styled.div`
  margin-bottom: 6px;

  color: ${({ theme }) => theme.colors.warning};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 1px;
  text-transform: uppercase;
`;

const HintText = styled.p`
  color: ${({ theme }) => theme.colors.text};
  font-size: 13px;
  line-height: 1.8;
`;

const Notice = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
`;

export function HintPanel({
  hints,
  remaining,
  busy,
  requesting,
  active,
  onRequest,
}: HintPanelProps) {
  return (
    <Card>
      <CardHeader>
        <HeaderTitle>
          <Lightbulb size={17} />
          <SectionTitle>Investigation hints</SectionTitle>
        </HeaderTitle>

        <MutedText>
          {remaining}/{MAX_HINTS} available
        </MutedText>
      </CardHeader>

      <CardBody>
        <Content>
          {hints.length === 0 && (
            <MutedText>
              Need help deciding what to investigate next?
              Reveal a hint for additional guidance.
            </MutedText>
          )}

          {hints.map((hint, index) => (
            <Hint key={index}>
              <HintLabel>Hint {index + 1}</HintLabel>
              <HintText>{hint}</HintText>
            </Hint>
          ))}

          <Notice>
            <Info size={14} />
            <span>
              Each revealed hint reduces your
              independence score by 5 points.
            </span>
          </Notice>

          <Footer>
            <Button
              $variant="secondary"
              disabled={busy || !active || remaining === 0}
              onClick={() => void onRequest()}
            >
              {requesting
                ? <Spinner />
                : <Lightbulb size={15} />}

              {remaining === 0
                ? "All hints revealed"
                : requesting
                  ? "Revealing hint..."
                  : "Reveal next hint"}
            </Button>
          </Footer>
        </Content>
      </CardBody>
    </Card>
  );
}
