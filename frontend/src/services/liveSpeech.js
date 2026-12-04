export function startLiveHubListener({
  language = "en",
  onInterim,
  onFinal,
  onStatus,
}) {
  const Recognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!Recognition) {
    onStatus?.("Speech recognition is not supported in this browser.");
    return null;
  }

  const recognition = new Recognition();
  recognition.lang = language === "ur" ? "ur-PK" : "en-US";
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    onStatus?.(language === "ur" ? "سن رہا ہے..." : "Listening...");
  };

  recognition.onresult = (event) => {
    const latest = event.results[event.results.length - 1];
    const transcript = (latest?.[0]?.transcript || "").trim();
    if (!transcript) return;

    if (!latest.isFinal) {
      onInterim?.(transcript);
      return;
    }

    onFinal?.(transcript);
  };

  recognition.onerror = (event) => {
    if (event.error !== "aborted" && event.error !== "no-speech") {
      onStatus?.(`Mic notice (${event.error}) — retrying...`);
    }
  };

  try {
    recognition.start();
  } catch {
    // Ignore if already started
  }

  return recognition;
}