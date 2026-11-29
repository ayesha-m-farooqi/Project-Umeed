import { useEffect, useRef, useState } from "react";
import BigButton from "../components/BigButton";
import Captions from "../components/Captions";
import useSpeech from "../hooks/useSpeech";
import useVoiceChoice from "../hooks/useVoiceChoice";

const PROMPT_TEXT = "Would you like to proceed with text or voice?";

export default function ModeSelect({ onChooseMode }) {
  const { speak, stop } = useSpeech();
  const [canListen, setCanListen] = useState(false);
  const startedRef = useRef(false);

  const isSecure =
    typeof window !== "undefined" &&
    (window.isSecureContext ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    speak(PROMPT_TEXT, "en-US", () => {
      setCanListen(true);
    });

    // Fallback in case speechSynthesis is silent/blocked before user interaction
    const fallbackTimer = setTimeout(() => {
      setCanListen(true);
    }, 3500);

    return () => {
      clearTimeout(fallbackTimer);
    };
  }, [speak]);

  const { heardText, listening } = useVoiceChoice({
    enabled: canListen && isSecure,
    language: "en",
    commands: [
      {
        pattern: /\b(voice|speak|audio|bol)\b|آواز|بول/i,
        action: () => {
          stop();
          onChooseMode("voice");
        },
      },
      {
        pattern: /\b(text|type|read|likh)\b|ٹیکسٹ|لکھ/i,
        action: () => {
          stop();
          onChooseMode("text");
        },
      },
    ],
  });

  return (
    <main className="app">
      <h1>Project Umeed</h1>
      <Captions text={PROMPT_TEXT} />

      {!isSecure && (
        <p role="alert">
          Voice input requires localhost or HTTPS. Open http://localhost:3000 or tap a button below.
        </p>
      )}

      <p aria-live="polite">
        {listening
          ? `Listening... Say "Text" or "Voice"${heardText ? ` (Heard: "${heardText}")` : ""}`
          : 'Tap a button below or say "Text" or "Voice".'}
      </p>

      <BigButton
        label="Proceed with Voice"
        icon="🎙️"
        onClick={() => {
          stop();
          onChooseMode("voice");
        }}
      />

      <BigButton
        label="Proceed with Text"
        icon="⌨️"
        variant="secondary"
        onClick={() => {
          stop();
          onChooseMode("text");
        }}
      />
    </main>
  );
}