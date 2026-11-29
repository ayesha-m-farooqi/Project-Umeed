const API_BASE = process.env.REACT_APP_API_URL || "http://localhost:8000/api/v1";
let currentAudio = null;

export function stopSpeaking() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakPrompt(text, language = "en") {
  stopSpeaking();

  // 1. Try your Flask backend TTS (/api/v1/assistant/speak)
  try {
    const res = await fetch(`${API_BASE}/assistant/speak`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, language }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.audio_url) {
        return await new Promise((resolve) => {
          const audio = new Audio(`${BACKEND_ORIGIN}${data.audio_url}`);
          currentAudio = audio;
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          audio.play().catch(() => resolve());
        });
      }
    }
  } catch {
    // Fall back to browser speech if backend is offline
  }

  // 2. Reliable browser speechSynthesis fallback
  if ("speechSynthesis" in window) {
    return await new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === "ur" ? "ur-PK" : "en-US";
      utterance.rate = 0.95;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    });
  }
}

export function startVoiceListener({ language = "en", onResult, onStatus }) {
  const Recognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!Recognition) {
    onStatus?.("Voice recognition is not supported in this browser. Tap a button below.");
    return null;
  }

  const recognition = new Recognition();
  recognition.lang = language === "ur" ? "ur-PK" : "en-US";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => onStatus?.("Listening... Say 'Voice' or 'Text'");
  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript.trim().toLowerCase();
    onResult?.(transcript);
  };
  recognition.onerror = (event) => {
    if (event.error !== "aborted") {
      onStatus?.("Didn't catch that. Tap anywhere to speak again or choose below.");
    }
  };

  try {
    recognition.start();
  } catch {
    // Ignore if already started
  }

  return recognition;
}