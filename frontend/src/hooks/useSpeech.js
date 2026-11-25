import { USE_MOCKS } from "../api/client";

// Audio files backend ke root se aati hain. Host confirm hone par .env mein badal sakte ho.
const MEDIA_BASE = process.env.REACT_APP_MEDIA_URL || "http://localhost:8000";

export default function useSpeech() {
  function speak(text, lang = "en-US") {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    window.speechSynthesis.speak(utterance);
  }

  function stop() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  // Backend ki audio_url chalata hai. Mock mode ya error par browser awaaz se text bolta hai.
  function play(audioUrl, fallbackText, lang = "en-US") {
    if (USE_MOCKS || !audioUrl) {
      speak(fallbackText, lang);
      return;
    }
    const audio = new Audio(`${MEDIA_BASE}${audioUrl}`);
    audio.play().catch(() => speak(fallbackText, lang));
  }

  return { speak, stop, play };
}