import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import {
  Activity,
  ArrowUpRight,
  Send,
  UserRound,
  MessagesSquare,
  Info,
} from "lucide-react";

import styled from "styled-components";

import {
  Card,
  CardHeader,
  SectionTitle,
  Button,
  Spinner,
  TextArea,
} from "../../components/ui/primitives";

import {
  MAX_CHAT_LENGTH,
  MAX_AI_INTERACTIONS,
  type ChatMessage,
  type EvidenceCategory,
} from "../../types/incident";

import { useVoice } from "../../hooks/useVoice";
import { VoiceControls } from "./VoiceControls";

interface ChatPanelProps {
  messages: ChatMessage[];
  pendingMessage: string | null;
  inspected: EvidenceCategory[];
  remaining: number;
  busy: boolean;
  sending: boolean;
  active: boolean;
  onSend: (message: string) => Promise<boolean>;
}

const Panel = styled(Card)`
  display: flex;
  flex-direction: column;
  height: 760px;
  overflow: hidden;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    height: 720px;
  }
`;

const HeaderTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const MentorIcon = styled.div`
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;

  background: ${({ theme }) => theme.colors.accentMuted};
  color: ${({ theme }) => theme.colors.accent};
  border-radius: 6px;
`;

const Subtitle = styled.div`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
`;

const Usage = styled.div`
  text-align: right;
  white-space: nowrap;
`;

const UsageValue = styled.div`
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
`;

const Conversation = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;

  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 20px;
`;

const Welcome = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 8px 0;
`;

const WelcomeIcon = styled.div`
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;

  background: ${({ theme }) => theme.colors.accentMuted};
  color: ${({ theme }) => theme.colors.accent};
  border-radius: 8px;
`;

const WelcomeTitle = styled.h3`
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.3px;
`;

const WelcomeText = styled.p`
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 13px;
  line-height: 1.8;
`;

const Suggestions = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Suggestion = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 12px;

  color: ${({ theme }) => theme.colors.textSecondary};
  background: ${({ theme }) => theme.colors.background};

  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};

  font-size: 12px;
  text-align: left;
  transition: ${({ theme }) => theme.transition};

  &:hover:not(:disabled) {
    border-color: ${({ theme }) => theme.colors.accent};
    color: ${({ theme }) => theme.colors.text};
  }

  &:disabled {
    opacity: 0.5;
  }

  svg {
    color: ${({ theme }) => theme.colors.accent};
    flex-shrink: 0;
  }
`;

const Message = styled.div<{ $user: boolean }>`
  display: flex;
  flex-direction: column;

  align-items: ${({ $user }) =>
    $user ? "flex-end" : "flex-start"};

  gap: 8px;
`;

const MessageHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 7px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 10px;
`;

const Avatar = styled.div<{ $user: boolean }>`
  display: grid;
  place-items: center;
  width: 23px;
  height: 23px;

  color: ${({ theme, $user }) =>
    $user
      ? theme.colors.textSecondary
      : theme.colors.accent};

  background: ${({ theme, $user }) =>
    $user
      ? theme.colors.surfaceRaised
      : theme.colors.accentMuted};

  border-radius: 5px;
`;

const Author = styled.span`
  font-weight: 600;
  font-size: 11px;
`;

const Bubble = styled.div<{ $user: boolean }>`
  max-width: ${({ $user }) =>
    $user ? "90%" : "100%"};

  padding: ${({ $user }) =>
    $user ? "12px 14px" : "14px 16px"};

  background: ${({ theme, $user }) =>
    $user
      ? theme.colors.surfaceRaised
      : theme.colors.background};

  color: ${({ theme }) => theme.colors.text};

  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};

  font-size: 13px;
  line-height: 1.85;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

const Pending = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 12px;
`;

const Composer = styled.form`
  padding: 16px;

  background: ${({ theme }) => theme.colors.sidebar};

  border-top: 1px solid
    ${({ theme }) => theme.colors.border};
`;

const ChatInput = styled(TextArea)`
  display: block;
  min-height: 76px;
  max-height: 140px;
  font-size: 13px;
`;

const ComposerActions = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 10px;
`;

const Counter = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 11px;
  font-variant-numeric: tabular-nums;
`;

const VoiceSection = styled.div`
  margin-top: 12px;
  padding-top: 12px;

  border-top: 1px solid
    ${({ theme }) => theme.colors.border};
`;

const Disclaimer = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 12px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 10px;

  svg {
    flex-shrink: 0;
    margin-top: 1px;
  }
`;

function getSuggestions(
  inspected: EvidenceCategory[],
): string[] {
  if (inspected.length === 0) {
    return [
      "Where should I begin my investigation?",
      "How should I approach this incident?",
    ];
  }

  return [
    "What stands out in the evidence I have inspected?",
    "What hypotheses should I investigate next?",
    "What evidence is still missing?",
  ];
}

function ChatEntry({
  message,
}: {
  message: ChatMessage;
}) {
  const user = message.role === "user";

  return (
    <Message $user={user}>
      <MessageHeader>
        <Avatar $user={user}>
          {user
            ? <UserRound size={13} />
            : <Activity size={14} />}
        </Avatar>

        <Author>
          {user ? "You" : "IncidentPilot AI"}
        </Author>

        <span>
          {new Date(message.createdAt).toLocaleTimeString(
            [],
            {
              hour: "2-digit",
              minute: "2-digit",
            },
          )}
        </span>
      </MessageHeader>

      <Bubble $user={user}>
        {message.content}
      </Bubble>
    </Message>
  );
}

export function ChatPanel({
  messages,
  pendingMessage,
  inspected,
  remaining,
  busy,
  sending,
  active,
  onSend,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");

  const conversationRef =
    useRef<HTMLDivElement>(null);

  const inputRef =
    useRef<HTMLTextAreaElement>(null);

  const submitLock = useRef(false);

  const disabled =
    busy || !active || remaining === 0;

  // Append recognized speech to the editable message draft.
  const voice = useVoice((transcript) => {
    setDraft((current) =>
      `${current.trim()} ${transcript}`
        .trim()
        .slice(0, MAX_CHAT_LENGTH),
    );
  });

  const {
    stopListening,
    listening,
    stopSpeaking,
  } = voice;

  const latestResponse = [...messages]
    .reverse()
    .find((message) => message.role === "assistant");

  // Scroll the conversation without moving the entire page.
  useEffect(() => {
    const conversation = conversationRef.current;

    if (conversation) {
      conversation.scrollTop = conversation.scrollHeight;
    }
  }, [messages, pendingMessage, sending]);

  useEffect(() => {
    if (disabled && listening) {
      stopListening();
    }
  }, [disabled, listening, stopListening]);

  async function submitMessage(event?: FormEvent) {
    event?.preventDefault();

    const message = draft.trim();

    if (
      !message ||
      disabled ||
      listening ||
      submitLock.current
    ) {
      return;
    }

    submitLock.current = true;
    stopSpeaking();
    setDraft("");

    try {
      const success = await onSend(message);

      if (!success) {
        setDraft(message);
      }
    } catch {
      setDraft(message);
    } finally {
      submitLock.current = false;
      inputRef.current?.focus();
    }
  }

  function chooseSuggestion(question: string) {
    setDraft(question);
    inputRef.current?.focus();
  }

  return (
    <Panel>
      <CardHeader>
        <HeaderTitle>
          <MentorIcon>
            <Activity size={18} />
          </MentorIcon>

          <div>
            <SectionTitle>
              AI incident mentor
            </SectionTitle>

            <Subtitle>
              Investigation assistance
            </Subtitle>
          </div>
        </HeaderTitle>

        <Usage>
          <UsageValue>
            {remaining}/{MAX_AI_INTERACTIONS}
          </UsageValue>

          <Subtitle>Remaining</Subtitle>
        </Usage>
      </CardHeader>

      <Conversation
        ref={conversationRef}
        role="log"
        aria-label="Incident mentor conversation"
        aria-live="polite"
      >
        {messages.length === 0 && !pendingMessage && (
          <Welcome>
            <WelcomeIcon>
              <MessagesSquare size={23} />
            </WelcomeIcon>

            <WelcomeTitle>
              Your investigation companion
            </WelcomeTitle>

            <WelcomeText>
              I'm here to help you interpret evidence,
              evaluate hypotheses and identify useful
              next steps. You remain responsible for
              determining the final root cause.
            </WelcomeText>

            <Suggestions>
              {getSuggestions(inspected).map((question) => (
                <Suggestion
                  key={question}
                  type="button"
                  disabled={disabled || listening}
                  onClick={() => chooseSuggestion(question)}
                >
                  {question}
                  <ArrowUpRight size={14} />
                </Suggestion>
              ))}
            </Suggestions>
          </Welcome>
        )}

        {messages.map((message, index) => (
          <ChatEntry
            key={`${message.createdAt}-${index}`}
            message={message}
          />
        ))}

        {pendingMessage && (
          <Message $user>
            <MessageHeader>
              <Avatar $user>
                <UserRound size={13} />
              </Avatar>

              <Author>You</Author>
              <span>Sending</span>
            </MessageHeader>

            <Bubble $user>
              {pendingMessage}
            </Bubble>
          </Message>
        )}

        {sending && (
          <Pending role="status">
            <Spinner />
            Analyzing investigation context...
          </Pending>
        )}
      </Conversation>

      <Composer
        onSubmit={(event) => void submitMessage(event)}
      >
        <ChatInput
          id="incident-mentor-message"
          name="message"
          ref={inputRef}
          aria-label="Message the incident mentor"
          value={draft}
          maxLength={MAX_CHAT_LENGTH}
          disabled={disabled}
          placeholder={
            !active
              ? "Investigation is no longer active"
              : remaining === 0
                ? "AI interaction limit reached"
                : listening
                  ? "Listening to your message..."
                  : "Ask about the incident..."
          }
          onChange={(event) =>
            setDraft(event.target.value)
          }
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              void submitMessage();
            }
          }}
        />

        <ComposerActions>
          <Counter>
            {draft.length}/{MAX_CHAT_LENGTH}
          </Counter>

          <Button
            type="submit"
            disabled={
              disabled || listening || !draft.trim()
            }
          >
            {sending
              ? <Spinner />
              : <Send size={15} />}

            {sending ? "Sending" : "Send"}
          </Button>
        </ComposerActions>

        <VoiceSection>
          <VoiceControls
            recognitionSupported={
              voice.recognitionSupported
            }
            synthesisSupported={
              voice.synthesisSupported
            }
            listening={voice.listening}
            speaking={voice.speaking}
            disabled={disabled}
            hasResponse={Boolean(latestResponse)}
            interimTranscript={voice.interimTranscript}
            error={voice.error}
            onStart={voice.startListening}
            onStop={voice.stopListening}
            onSpeak={() => {
              if (latestResponse) {
                voice.speak(latestResponse.content);
              }
            }}
            onStopSpeaking={voice.stopSpeaking}
          />
        </VoiceSection>

        <Disclaimer>
          <Info size={12} />

          <span>
            AI responses may be inaccurate.
          </span>
        </Disclaimer>
      </Composer>
    </Panel>
  );
}