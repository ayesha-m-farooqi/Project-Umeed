import { useEffect, useRef, useState } from "react";
import BigButton from "./BigButton";

// Browser ka Web Speech API istemal karta hai. Chrome mein behtareen chalta hai.
export default function VoiceButton({ onResult, lang = "en-US", label = "Tap and speak" }) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const recognitionRef = useRef(null);

  const SpeechRecognition =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  useEffect(() => {
    return () => recognitionRef.current?.abort();
  }, []);

  function start() {
    if (!SpeechRecognition) {
      setError("Voice input is not supported in this browser. Please use Chrome.");
      return;
    }
    setError("");

    const recognition = new SpeechRecognition();
    recognition.lang = lang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = (e) => {
      setListening(false);
      setError(`Voice error: ${e.error}`);
    };
    recognition.onresult = (e) => {
      const text = e.results[0][0].transcript;
      onResult?.(text);
    };

    recognitionRef.current = recognition;
    recognition.start();
  }

  function stop() {
    recognitionRef.current?.stop();
  }

  return (
    <div>
      <BigButton
        label={listening ? "Listening... tap to stop" : label}
        icon="🎤"
        variant={listening ? "danger" : "primary"}
        onClick={listening ? stop : start}
        ariaLabel={listening ? "Stop listening" : label}
      />
      {error && (
        <p className="voice-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}