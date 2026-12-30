import {
  Mic,
  MicOff,
  Volume2,
  Square,
  Info,
} from "lucide-react";

import styled, { keyframes } from "styled-components";

import { Button } from "../../components/ui/primitives";

const Pulse = keyframes`
  0%, 100% {
    opacity: 1;
  }

  50% {
    opacity: 0.4;
  }
`;

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Controls = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
`;

const RecordingButton = styled(Button)<{
  $recording: boolean;
}>`
  ${({ theme, $recording }) =>
    $recording &&
    `
      color: ${theme.colors.critical};
      border-color: ${theme.colors.critical};
      background: ${theme.colors.criticalBackground};
    `}
`;

const RecordingStatus = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  color: ${({ theme }) => theme.colors.critical};
  font-size: 11px;
`;

const RecordingDot = styled.span`
  width: 7px;
  height: 7px;
  border-radius: 50%;

  background: ${({ theme }) => theme.colors.critical};
  animation: ${Pulse} 1.2s infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const Transcript = styled.div`
  padding: 10px;
  border: 1px dashed
    ${({ theme }) => theme.colors.borderStrong};

  border-radius: 4px;

  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;
  font-style: italic;
  overflow-wrap: anywhere;
`;

const Privacy = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 6px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 10px;
  line-height: 1.6;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const VoiceError = styled.div`
  color: ${({ theme }) => theme.colors.critical};
  font-size: 11px;
  line-height: 1.6;
`;

interface VoiceControlsProps {
  recognitionSupported: boolean;
  synthesisSupported: boolean;
  listening: boolean;
  speaking: boolean;
  disabled: boolean;
  hasResponse: boolean;
  interimTranscript: string;
  error: string | null;
  onStart: () => void;
  onStop: () => void;
  onSpeak: () => void;
  onStopSpeaking: () => void;
}

export function VoiceControls({
  recognitionSupported,
  synthesisSupported,
  listening,
  speaking,
  disabled,
  hasResponse,
  interimTranscript,
  error,
  onStart,
  onStop,
  onSpeak,
  onStopSpeaking,
}: VoiceControlsProps) {
  return (
    <Container>
      <Controls>
        <RecordingButton
          type="button"
          $variant="secondary"
          $recording={listening}
          disabled={
            !listening &&
            (disabled || !recognitionSupported)
          }
          aria-pressed={listening}
          title={
            recognitionSupported
              ? "Dictate a message"
              : "Speech recognition is unavailable"
          }
          onClick={listening ? onStop : onStart}
        >
          {listening ? (
            <MicOff size={14} />
          ) : (
            <Mic size={14} />
          )}

          {listening ? "Stop recording" : "Dictate"}
        </RecordingButton>

        {synthesisSupported && (
          <Button
            type="button"
            $variant="secondary"
            disabled={
              !speaking &&
              (!hasResponse || listening)
            }
            aria-pressed={speaking}
            onClick={
              speaking ? onStopSpeaking : onSpeak
            }
          >
            {speaking ? (
              <Square size={13} />
            ) : (
              <Volume2 size={14} />
            )}

            {speaking ? "Stop audio" : "Read response"}
          </Button>
        )}
      </Controls>

      {listening && (
        <RecordingStatus role="status">
          <RecordingDot />
          Listening · Maximum 30 seconds
        </RecordingStatus>
      )}

      {interimTranscript && (
        <Transcript>{interimTranscript}</Transcript>
      )}

      {error && (
        <VoiceError role="alert">{error}</VoiceError>
      )}

      <Privacy>
        <Info size={12} />

        <span>
          {recognitionSupported
            ? "Voice recognition may use your browser provider's speech service. Review dictated text before sending."
            : "Voice recognition is unavailable in this browser. Text input remains available."}
        </span>
      </Privacy>
    </Container>
  );
}