import { useCallback, useEffect, useRef, useState } from "react";
import { speakPrompt, stopSpeaking } from "../services/speech";
import "./EntryPageTryTest.css";

const API_BASE = process.env.REACT_APP_API_URL || "/api/v1";

export default function EntryPageTryTest({ onComplete }) {
  const [storyText, setStoryText] = useState("");
  const [status, setStatus] = useState("Tap anywhere or wait a moment to speak...");
  const [isListening, setIsListening] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const recognitionRef = useRef(null);
  const aliveRef = useRef(true);
  const hasGreetedRef = useRef(false);
  const isAnalyzingRef = useRef(false);
  const accumulatedStoryRef = useRef("");
  const silenceTimerRef = useRef(null);

  const analyzeAndProceed = useCallback(
    async (spokenOrTypedStory) => {
      const clean = (spokenOrTypedStory || "").trim();
      if (!clean || isAnalyzingRef.current) return;

      isAnalyzingRef.current = true;
      setIsAnalyzing(true);
      setIsListening(false);
      setStoryText(clean);
      setStatus("Understanding your needs...");

      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      }

      let data = null;
      try {
        const res = await fetch(`${API_BASE}/assistant/understand-user`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ story: clean }),
        });
        if (res.ok) {
          data = await res.json();
        }
      } catch {
        // Network/proxy fallback below so user is never blocked
      }

      if (!data) {
        const lower = clean.toLowerCase();
        const disabilities = [];

        if (
          lower.includes("deaf") ||
          lower.includes("hearing") ||
          lower.includes("ear") ||
          lower.includes("cannot hear") ||
          lower.includes("can't hear")
        ) {
          disabilities.push("hearing");
        }

        if (
          lower.includes("blind") ||
          lower.includes("see") ||
          lower.includes("eyes") ||
          lower.includes("cannot see") ||
          lower.includes("can't see")
        ) {
          disabilities.push("visual");
        }

        if (
          lower.includes("hand") ||
          lower.includes("accident") ||
          lower.includes("move") ||
          lower.includes("walk") ||
          lower.includes("disable") ||
          lower.includes("disabled")
        ) {
          disabilities.push("mobility");
        }

        if (!disabilities.length) {
          disabilities.push("visual");
        }

        const nameMatch = clean.match(/\b(?:i am|i'm|my name is)\s+([a-zA-Z]+)/i);
        data = {
          name: nameMatch ? nameMatch[1] : "Friend",
          language: "en",
          disabilities,
          hands_free: true,
          reply: "Got it. Opening your personalized Umeed workspace now.",
        };
      }

      setStatus(data.reply);
      await Promise.race([
        speakPrompt(data.reply, data.language || "en").catch(() => {}),
        new Promise((r) => setTimeout(r, 2500)),
      ]);

      onComplete({
        mode: data.hands_free ? "voice" : "text",
        language: data.language || "en",
        needsRegistration: true,
        user: {
          id: null,
          name: data.name || "Friend",
          disabilities: (data.disabilities || []).map((t) => ({ type: t })),
        },
        emergencyContact: null,
      });
    },
    [onComplete]
  );

  const beginListening = useCallback(() => {
    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!Recognition) {
      setStatus("Voice recognition not supported in this browser. Type your story below.");
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      try {
        recognitionRef.current.abort();
      } catch {}
    }

    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (!aliveRef.current) return;
      setIsListening(true);
      setStatus("Listening... Speak your full story (take your time).");
    };

    recognition.onresult = (event) => {
      if (!aliveRef.current || isAnalyzingRef.current) return;

      let finalChunk = "";
      let interimChunk = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) {
          finalChunk += " " + piece;
        } else {
          interimChunk += " " + piece;
        }
      }

      if (finalChunk.trim()) {
        accumulatedStoryRef.current = (
          accumulatedStoryRef.current + " " + finalChunk.trim()
        ).trim();
      }

      const combinedDisplay = (
        accumulatedStoryRef.current + " " + interimChunk.trim()
      ).trim();

      if (combinedDisplay) {
        setStoryText(combinedDisplay);
        setStatus("Keep speaking... I'll continue automatically when you finish.");

        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          if (aliveRef.current && accumulatedStoryRef.current.trim()) {
            analyzeAndProceed(accumulatedStoryRef.current);
          }
        }, 2300);
      }
    };

    recognition.onerror = (event) => {
      if (!aliveRef.current) return;
      if (event.error !== "aborted" && event.error !== "no-speech") {
        setStatus(`Mic notice (${event.error}) — tap 'Tap to Speak' or type below.`);
        setIsListening(false);
      }
    };

    recognition.onend = () => {
      if (!aliveRef.current || isAnalyzingRef.current) return;
      setIsListening(false);
      if (accumulatedStoryRef.current.trim()) {
        analyzeAndProceed(accumulatedStoryRef.current);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {}
  }, [analyzeAndProceed]);

  useEffect(() => {
    aliveRef.current = true;

    const welcome = async () => {
      if (hasGreetedRef.current) return;
      hasGreetedRef.current = true;

      const greeting =
        "Assalam-o-Alaikum, welcome to Umeed. Tell me your name and how I can help you today.";
      setStatus(greeting);
      await speakPrompt(greeting, "en");
      await new Promise((r) => setTimeout(r, 450));
      if (aliveRef.current && !isAnalyzingRef.current) {
        beginListening();
      }
    };

    welcome();

    return () => {
      aliveRef.current = false;
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      stopSpeaking();
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      }
    };
  }, [beginListening]);

  return (
    <main className="trytest-screen">
      <div className="trytest-card">
        <span className="trytest-badge">UMEED • AI ACCESSIBILITY</span>
        <h1>Tell Umeed your story</h1>
        <p className="trytest-sub">
          Speak naturally—for example: &ldquo;Hey, I&apos;m Ayesha. I can&apos;t see and I hurt my right hand.&rdquo;
        </p>

        <div className={`trytest-status ${isListening ? "listening" : ""}`} aria-live="polite">
          {status}
        </div>

        <form
          className="trytest-form"
          onSubmit={(e) => {
            e.preventDefault();
            analyzeAndProceed(storyText);
          }}
        >
          <textarea
            rows={3}
            value={storyText}
            onChange={(e) => {
              setStoryText(e.target.value);
              accumulatedStoryRef.current = e.target.value;
            }}
            placeholder="Speak aloud or type how Umeed can support you..."
            disabled={isAnalyzing}
          />

          <div className="trytest-buttons">
            <button
              type="button"
              className="mic-retry-btn"
              onClick={beginListening}
              disabled={isAnalyzing}
            >
              {isListening ? "Listening..." : "Tap to Speak"}
            </button>

            <button
              type="submit"
              className="continue-btn"
              disabled={isAnalyzing || !storyText.trim()}
            >
              {isAnalyzing ? "Personalizing..." : "Continue"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}