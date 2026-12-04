const API_BASE = process.env.REACT_APP_API_URL || "/api/v1";
const BACKEND_ORIGIN = API_BASE.replace(/\/api\/v1\/?$/, "");

let currentAudio = null;

export function stopSpeaking() {
  window.__umeedSpeaking = false;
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
  window.__umeedSpeaking = true;

  const finish = (resolve) => {
    window.__umeedSpeaking = false;
    resolve();
  };

  // 1. Try Flask backend TTS (/api/v1/assistant/speak)
  try {
    const res = await fetch(`${API_BASE}/assistant/speak`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, language }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.audio_url) {
        const normalizedPath = data.audio_url.startsWith("/")
          ? data.audio_url
          : `/${data.audio_url}`;
        const audioSrc = data.audio_url.startsWith("http")
          ? data.audio_url
          : `${BACKEND_ORIGIN}${normalizedPath}`;

        return await new Promise((resolve) => {
          const audio = new Audio(audioSrc);
          currentAudio = audio;
          const safetyTimer = setTimeout(() => finish(resolve), 10000);

          audio.onended = () => {
            clearTimeout(safetyTimer);
            finish(resolve);
          };
          audio.onerror = () => {
            clearTimeout(safetyTimer);
            finish(resolve);
          };
          audio.play().catch(() => {
            clearTimeout(safetyTimer);
            finish(resolve);
          });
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
      const safetyTimer = setTimeout(() => finish(resolve), 10000);

      utterance.onend = () => {
        clearTimeout(safetyTimer);
        finish(resolve);
      };
      utterance.onerror = () => {
        clearTimeout(safetyTimer);
        finish(resolve);
      };
      window.speechSynthesis.speak(utterance);
    });
  }

  window.__umeedSpeaking = false;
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