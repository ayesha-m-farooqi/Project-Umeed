import { useEffect, useRef, useState } from "react";
import { speakPrompt, startVoiceListener, stopSpeaking } from "../services/speech";
import "./EntryPage.css";

const PROMPTS = {
  en: {
    welcome:
      "Welcome to Umeed. Say Voice for hands-free spoken guidance, or say Text for screen reading.",
    hint: "Tap anywhere on the screen to activate voice, or choose a mode below.",
    voiceLabel: "VOICE",
    voiceSub: "No clicking • Guided by speech",
    textLabel: "TEXT",
    textSub: "Clear on-screen text & captions",
  },
  ur: {
    welcome:
      "امید میں خوش آمدید۔ آواز کے ذریعے استعمال کرنے کے لیے وائس کہیں، یا لکھائی کے لیے ٹیکسٹ کہیں۔",
    hint: "آواز آن کرنے کے لیے اسکرین پر کہیں بھی ٹچ کریں، یا نیچے سے منتخب کریں۔",
    voiceLabel: "وائس (VOICE)",
    voiceSub: "بغیر کلک کیے • آواز کے ذریعے رہنمائی",
    textLabel: "ٹیکسٹ (TEXT)",
    textSub: "اسکرین پر واضح تحریر",
  },
};

export default function EntryPage({ onSelectMode }) {
  const [language, setLanguage] = useState("en");
  const [status, setStatus] = useState(PROMPTS.en.hint);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef(null);

  const copy = PROMPTS[language];

  const handleChoose = (mode) => {
    stopSpeaking();
    recognitionRef.current?.abort();
    onSelectMode({ mode, language });
  };

  const runAssistantGreeting = async () => {
    recognitionRef.current?.abort();
    setIsListening(false);
    setIsSpeaking(true);
    setStatus(copy.welcome);

    await speakPrompt(copy.welcome, language);
    setIsSpeaking(false);

    setIsListening(true);
    recognitionRef.current = startVoiceListener({
      language,
      onStatus: (msg) => setStatus(msg),
      onResult: (transcript) => {
        setIsListening(false);
        if (
          transcript.includes("voice") ||
          transcript.includes("speak") ||
          transcript.includes("وائس") ||
          transcript.includes("آواز")
        ) {
          handleChoose("voice");
        } else if (
          transcript.includes("text") ||
          transcript.includes("read") ||
          transcript.includes("ٹیکسٹ")
        ) {
          handleChoose("text");
        } else {
          setStatus(`Heard: "${transcript}". Say "Voice" or "Text".`);
        }
      },
    });
  };

  useEffect(() => {
    setStatus(PROMPTS[language].hint);
    return () => {
      stopSpeaking();
      recognitionRef.current?.abort();
    };
  }, [language]);

  return (
    <main
      className="entry-screen"
      dir={language === "ur" ? "rtl" : "ltr"}
      onClick={(e) => {
        // Tapping background activates voice prompt + mic for blind users without needing button precision
        if (e.target.closest("button")) return;
        runAssistantGreeting();
      }}
    >
      {/* Top Language Switcher */}
      <header className="entry-header">
        <div className="lang-toggle" role="group" aria-label="Language selection">
          <button
            type="button"
            className={language === "en" ? "active" : ""}
            onClick={() => setLanguage("en")}
          >
            English
          </button>
          <button
            type="button"
            className={language === "ur" ? "active" : ""}
            onClick={() => setLanguage("ur")}
          >
            اردو
          </button>
        </div>
      </header>

      {/* Center Brand + Assistant Prompt (matches your wireframe) */}
      <section className="entry-center">
        <h1 className="brand-title">UMEED</h1>

        <button
          type="button"
          className={`assistant-orb ${isSpeaking ? "speaking" : ""} ${
            isListening ? "listening" : ""
          }`}
          onClick={runAssistantGreeting}
          aria-label="Replay assistant prompt and start listening"
        >
          <span className="orb-bars" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </button>

        <p className="assistant-caption" role="status" aria-live="polite">
          {status}
        </p>
      </section>

      {/* Bottom VOICE / TEXT Choice Cards */}
      <section className="mode-grid" aria-label="Choose interaction mode">
        <button
          type="button"
          className="mode-card mode-voice"
          onClick={() => handleChoose("voice")}
        >
          <span className="mode-title">{copy.voiceLabel}</span>
          <span className="mode-sub">{copy.voiceSub}</span>
        </button>

        <button
          type="button"
          className="mode-card mode-text"
          onClick={() => handleChoose("text")}
        >
          <span className="mode-title">{copy.textLabel}</span>
          <span className="mode-sub">{copy.textSub}</span>
        </button>
      </section>
    </main>
  );
}