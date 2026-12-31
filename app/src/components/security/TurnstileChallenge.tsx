import {
  useEffect,
  useRef,
  useState,
} from "react";

import styled from "styled-components";

interface TurnstileOptions {
  sitekey: string;
  action: string;
  theme: "dark" | "light" | "auto";
  size: "normal" | "compact" | "flexible";

  callback: (token: string) => void;

  "expired-callback": () => void;
  "error-callback": () => void;
}

interface TurnstileApi {
  render(
    container: HTMLElement,
    options: TurnstileOptions,
  ): string;

  remove(widgetId: string): void;
}

type TurnstileWindow = Window & {
  turnstile?: TurnstileApi;
};

interface TurnstileChallengeProps {
  onToken: (token: string | null) => void;
}

const SCRIPT_ID = "cloudflare-turnstile";

const SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let scriptPromise: Promise<TurnstileApi> | null =
  null;

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
  min-width: 0;
`;

const WidgetContainer = styled.div`
  width: 100%;
  min-height: 65px;
`;

const StatusText = styled.p`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.typography.size.sm};
`;

const ErrorText = styled.p`
  color: ${({ theme }) => theme.colors.critical};
  font-size: ${({ theme }) => theme.typography.size.sm};
`;

const RetryButton = styled.button`
  align-self: flex-start;
  background: transparent;
  border: 0;
  padding: 0;
  cursor: pointer;

  color: ${({ theme }) => theme.colors.accent};

  font-size: ${({ theme }) => theme.typography.size.sm};
`;

// Load the Cloudflare script only once.
// Shared loading supports React StrictMode safely.
function loadTurnstile(): Promise<TurnstileApi> {
  const browser = window as TurnstileWindow;

  if (browser.turnstile) {
    return Promise.resolve(browser.turnstile);
  }

  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise<TurnstileApi>(
    (resolve, reject) => {
      let script =
        document.getElementById(
          SCRIPT_ID,
        ) as HTMLScriptElement | null;

      const existing = script !== null;

      if (!script) {
        script = document.createElement("script");
        script.id = SCRIPT_ID;
        script.src = SCRIPT_URL;
        script.async = true;
        script.defer = true;
      }

      const currentScript = script;

      const timeout = window.setTimeout(() => {
        cleanup();

        currentScript.remove();

        reject(
          new Error("Verification loading timed out."),
        );
      }, 15000);

      function cleanup() {
        window.clearTimeout(timeout);

        currentScript.removeEventListener(
          "load",
          handleLoad,
        );

        currentScript.removeEventListener(
          "error",
          handleError,
        );
      }

      function handleLoad() {
        cleanup();

        if (browser.turnstile) {
          resolve(browser.turnstile);
        } else {
          currentScript.remove();

          reject(
            new Error("Verification is unavailable."),
          );
        }
      }

      function handleError() {
        cleanup();

        currentScript.remove();

        reject(
          new Error("Unable to load verification."),
        );
      }

      currentScript.addEventListener(
        "load",
        handleLoad,
        { once: true },
      );

      currentScript.addEventListener(
        "error",
        handleError,
        { once: true },
      );

      if (!existing) {
        document.head.appendChild(currentScript);
      }
    },
  ).catch((error) => {
    scriptPromise = null;
    throw error;
  });

  return scriptPromise;
}

export function TurnstileChallenge({
  onToken,
}: TurnstileChallengeProps) {
  const containerRef =
    useRef<HTMLDivElement | null>(null);

  const callbackRef = useRef(onToken);

  const [loading, setLoading] = useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    callbackRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let cancelled = false;

    let api: TurnstileApi | null = null;
    let widgetId: string | null = null;

    callbackRef.current(null);

    setLoading(true);
    setError(null);

    const siteKey =
      import.meta.env.VITE_TURNSTILE_SITE_KEY;

    if (!siteKey) {
      setLoading(false);

      setError(
        "Human verification is not configured.",
      );

      return;
    }

    async function initialize() {
      try {
        api = await loadTurnstile();

        if (cancelled || !containerRef.current) {
          return;
        }

        widgetId = api.render(
          containerRef.current,
          {
            sitekey: siteKey,
            action: "start_investigation",
            theme: "dark",
            size: "flexible",

            callback(token) {
              if (cancelled) return;

              setError(null);
              callbackRef.current(token);
            },

            "expired-callback"() {
              if (cancelled) return;

              callbackRef.current(null);

              setError(
                "Verification expired. Please verify again.",
              );
            },

            "error-callback"() {
              if (cancelled) return;

              callbackRef.current(null);

              setError(
                "Verification failed. Please try again.",
              );
            },
          },
        );

        setLoading(false);
      } catch (error) {
        if (cancelled) return;

        setLoading(false);

        setError(
          error instanceof Error
            ? error.message
            : "Unable to initialize verification.",
        );
      }
    }

    void initialize();

    // Remove the widget when leaving the challenge.
    return () => {
      cancelled = true;

      if (api && widgetId !== null) {
        api.remove(widgetId);
      }
    };
  }, [attempt]);

  return (
    <Container>
      {loading && (
        <StatusText>
          Loading human verification...
        </StatusText>
      )}

      <WidgetContainer ref={containerRef} />

      {error && (
        <>
          <ErrorText role="alert">
            {error}
          </ErrorText>

          <RetryButton
            type="button"
            onClick={() =>
              setAttempt((current) => current + 1)
            }
          >
            Retry verification
          </RetryButton>
        </>
      )}
    </Container>
  );
}