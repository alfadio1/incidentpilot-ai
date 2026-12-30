import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

interface RecognitionAlternative {
  transcript: string;
}

interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: RecognitionAlternative;
}

interface RecognitionEvent {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    readonly [index: number]: RecognitionResult;
  };
}

interface RecognitionErrorEvent {
  error: string;
}

interface BrowserRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;

  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;

  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => BrowserRecognition;

type VoiceWindow = Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
};

const MAX_RECORDING_MS = 30_000;

function getRecognitionConstructor() {
  const browser = window as VoiceWindow;

  return (
    browser.SpeechRecognition ??
    browser.webkitSpeechRecognition
  );
}

export function useVoice(
  onTranscript: (transcript: string) => void,
) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] =
    useState("");

  const [error, setError] = useState<string | null>(null);

  const recognitionRef =
    useRef<BrowserRecognition | null>(null);

  const utteranceRef =
    useRef<SpeechSynthesisUtterance | null>(null);

  const timerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const callbackRef = useRef(onTranscript);

  useEffect(() => {
    callbackRef.current = onTranscript;
  }, [onTranscript]);

  const recognitionSupported =
    typeof window !== "undefined" &&
    Boolean(getRecognitionConstructor());

  const synthesisSupported =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window;

  function clearTimer() {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  // Stop recording and allow final recognition results.
  const stopListening = useCallback(() => {
    clearTimer();

    try {
      recognitionRef.current?.stop();
    } catch {
      // Recognition may already have stopped.
    }
  }, []);

  // Release speech synthesis resources.
  const stopSpeaking = useCallback(() => {
    const utterance = utteranceRef.current;

    if (utterance) {
      utterance.onend = null;
      utterance.onerror = null;
      utteranceRef.current = null;
    }

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    setSpeaking(false);
  }, []);

  function startListening() {
    if (recognitionRef.current) return;

    const Recognition = getRecognitionConstructor();

    if (!Recognition) {
      setError(
        "Speech recognition is not supported in this browser.",
      );
      return;
    }

    stopSpeaking();
    setError(null);
    setInterimTranscript("");

    const recognition = new Recognition();

    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";

      for (
        let index = event.resultIndex;
        index < event.results.length;
        index++
      ) {
        const result = event.results[index];

        const transcript =
          result[0]?.transcript ?? "";

        if (result.isFinal) {
          finalText += `${transcript} `;
        } else {
          interimText += `${transcript} `;
        }
      }

      if (finalText.trim()) {
        callbackRef.current(finalText.trim());
      }

      setInterimTranscript(interimText.trim());
    };

    recognition.onerror = (event) => {
      clearTimer();

      const messages: Record<string, string> = {
        "not-allowed":
          "Microphone access was denied. Check browser permissions.",
        "service-not-allowed":
          "The browser speech recognition service is unavailable.",
        "audio-capture":
          "No available microphone was detected.",
        "no-speech":
          "No speech was detected. Please try again.",
        network:
          "The speech recognition service could not connect.",
      };

      if (event.error !== "aborted") {
        setError(
          messages[event.error] ??
            "Voice recognition failed. Please try again.",
        );
      }

      setListening(false);
      setInterimTranscript("");
    };

    recognition.onend = () => {
      clearTimer();

      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }

      setListening(false);
      setInterimTranscript("");
    };

    try {
      recognitionRef.current = recognition;

      recognition.start();
      setListening(true);

      timerRef.current = setTimeout(() => {
        stopListening();
      }, MAX_RECORDING_MS);
    } catch {
      recognitionRef.current = null;
      setListening(false);

      setError(
        "Unable to start the microphone. Check browser permissions.",
      );
    }
  }

  // Read the selected AI response aloud.
  function speak(text: string) {
    if (!synthesisSupported || !text.trim()) return;

    stopListening();
    stopSpeaking();
    setError(null);

    const utterance = new SpeechSynthesisUtterance(
      text.replace(/[*#`]/g, ""),
    );

    utterance.lang = "en-US";
    utterance.rate = 1;
    utterance.pitch = 1;

    utterance.onend = () => {
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
        setSpeaking(false);
      }
    };

    utterance.onerror = (event) => {
      if (utteranceRef.current !== utterance) return;

      utteranceRef.current = null;
      setSpeaking(false);

      if (
        event.error !== "canceled" &&
        event.error !== "interrupted"
      ) {
        setError("Unable to play the voice response.");
      }
    };

    utteranceRef.current = utterance;
    setSpeaking(true);

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      utteranceRef.current = null;
      setSpeaking(false);
      setError("Unable to play the voice response.");
    }
  }

  // Release the microphone and audio on component unmount.
  useEffect(() => {
    return () => {
      clearTimer();

      const recognition = recognitionRef.current;

      if (recognition) {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;

        try {
          recognition.abort();
        } catch {
          // Recognition may already be inactive.
        }
      }

      recognitionRef.current = null;

      if (utteranceRef.current) {
        utteranceRef.current.onend = null;
        utteranceRef.current.onerror = null;
        utteranceRef.current = null;
      }

      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    recognitionSupported,
    synthesisSupported,
    listening,
    speaking,
    interimTranscript,
    error,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    clearError: () => setError(null),
  };
}