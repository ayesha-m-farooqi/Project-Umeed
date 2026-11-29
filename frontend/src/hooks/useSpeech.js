import { useCallback } from "react";

// Browser ki built-in text-to-speech. Koi install nahi chahiye.
export default function useSpeech() {
  const speak = useCallback((text, lang = "en-US", onEnd) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onEnd?.();
      return;
    }
    window.speechSynthesis.cancel(); // purani awaaz band
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;

    let finished = false;
    const done = () => {
      if (!finished) {
        finished = true;
        onEnd?.();
      }
    };

    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.speak(utterance);
  }, []);

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  return { speak, stop };
}