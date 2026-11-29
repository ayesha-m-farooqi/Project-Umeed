import { useCallback, useEffect, useRef, useState } from "react";
import BigButton from "../components/BigButton";
import Captions from "../components/Captions";
import { getUserId, BASE_URL } from "../api/client";
import { chat as sendChat, describeImage, speak as synthesizeSpeech } from "../api/assistant";
import useSpeech from "../hooks/useSpeech";
import useVoiceChoice from "../hooks/useVoiceChoice";

const BACKEND_HOST = (BASE_URL || "http://localhost:8000/api/v1").replace(/\/api\/v1\/?$/, "");
const ENTRY_PROMPT =
  "Be My Eyes is ready. Say describe image, speak again, emergency SOS, or go home.";

export default function BeMyEyes({ onNavigate, language = "en" }) {
  const userId = Number(getUserId()) || 1;
  const fileInputRef = useRef(null);
  const audioRef = useRef(null);
  const startedPromptRef = useRef(false);

  const { speak: browserSpeak, stop: stopBrowserSpeech } = useSpeech();

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [question, setQuestion] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [description, setDescription] = useState("");
  const [statusText, setStatusText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [canListen, setCanListen] = useState(false);

  const playAudioOrFallback = useCallback(
    (audioUrl, text = "", onDone) => {
      stopBrowserSpeech();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }

      let finished = false;
      const done = () => {
        if (!finished) {
          finished = true;
          onDone?.();
        }
      };

      if (audioUrl) {
        const fullUrl = audioUrl.startsWith("http")
          ? audioUrl
          : `${BACKEND_HOST}${audioUrl.startsWith("/") ? "" : "/"}${audioUrl}`;
        const audio = new Audio(fullUrl);
        audioRef.current = audio;
        audio.onended = done;
        audio.onerror = () => {
          if (text) browserSpeak(text, language === "ur" ? "ur-PK" : "en-US", done);
          else done();
        };
        audio.play().catch(() => {
          if (text) browserSpeak(text, language === "ur" ? "ur-PK" : "en-US", done);
          else done();
        });
      } else if (text) {
        browserSpeak(text, language === "ur" ? "ur-PK" : "en-US", done);
      } else {
        done();
      }
    },
    [browserSpeak, language, stopBrowserSpeech]
  );

  useEffect(() => {
    if (startedPromptRef.current) return;
    startedPromptRef.current = true;

    browserSpeak(ENTRY_PROMPT, language === "ur" ? "ur-PK" : "en-US", () => {
      setCanListen(true);
    });

    const fallbackTimer = setTimeout(() => {
      setCanListen(true);
    }, 3500);

    return () => {
      clearTimeout(fallbackTimer);
    };
  }, [browserSpeak, language]);

  const handleFileChange = useCallback((e) => {
    const file = e.target.files?.[0];
    setError("");
    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setError("Please select a JPG or PNG image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be 5 MB or smaller.");
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }, []);

  const runDescribeImage = useCallback(async () => {
    if (busy) return;
    setError("");

    if (!selectedFile) {
      const msg = "Please choose or capture a photo first.";
      setError(msg);
      browserSpeak(msg, language === "ur" ? "ur-PK" : "en-US");
      fileInputRef.current?.click();
      return;
    }

    setBusy(true);
    setStatusText("Describing image...");
    try {
      const data = await describeImage(userId, selectedFile, question.trim() || undefined);
      const text = data?.text || "No description returned.";
      setDescription(text);
      setStatusText("");
      playAudioOrFallback(data?.audio_url, text);
    } catch (err) {
      const msg = err.message || "Could not describe the image.";
      setError(msg);
      setStatusText("");
      browserSpeak(msg, language === "ur" ? "ur-PK" : "en-US");
    } finally {
      setBusy(false);
    }
  }, [busy, selectedFile, userId, question, playAudioOrFallback, browserSpeak, language]);

  const runSpeakCurrentText = useCallback(async () => {
    const textToSpeak = description.trim();
    if (!textToSpeak) {
      browserSpeak("There is no description to speak yet.", language === "ur" ? "ur-PK" : "en-US");
      return;
    }

    setError("");
    try {
      const data = await synthesizeSpeech(textToSpeak, language);
      playAudioOrFallback(data?.audio_url, textToSpeak);
    } catch {
      playAudioOrFallback(null, textToSpeak);
    }
  }, [description, language, playAudioOrFallback, browserSpeak]);

  const { heardText, listening } = useVoiceChoice({
    enabled: canListen && !busy,
    language,
    commands: [
      {
        pattern: /\b(describe|photo|image|picture|what is this)\b|تصویر|بیان/i,
        action: () => runDescribeImage(),
      },
      {
        pattern: /\b(speak|read|repeat|again)\b|سناؤ|دوبارہ/i,
        action: () => runSpeakCurrentText(),
      },
      {
        pattern: /\b(sos|emergency|help|madad|bachao)\b|ہنگامی|مدد/i,
        action: () => {
          stopBrowserSpeech();
          audioRef.current?.pause();
          onNavigate("sos");
        },
      },
      {
        pattern: /\b(back|home|menu|exit)\b|واپس|ہوم/i,
        action: () => {
          stopBrowserSpeech();
          audioRef.current?.pause();
          onNavigate("home");
        },
      },
    ],
  });

  async function handleDescribeImage(e) {
    e.preventDefault();
    await runDescribeImage();
  }

  async function handleAskFollowUp(e) {
    e.preventDefault();
    setError("");

    if (!followUp.trim()) {
      setError("Please enter a question for the assistant.");
      return;
    }

    setBusy(true);
    setStatusText("Asking assistant...");
    try {
      const data = await sendChat(userId, followUp.trim(), true);
      const text = data?.text || "";
      setDescription(text);
      setStatusText("");
      playAudioOrFallback(data?.audio_url, text);
    } catch (err) {
      setError(err.message || "Could not reach the assistant.");
      setStatusText("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app">
      <h1>Be My Eyes</h1>
      <Captions text={statusText || description || ENTRY_PROMPT} />

      <p aria-live="polite">
        {listening
          ? `Voice assistant listening...${heardText ? ` (Heard: "${heardText}")` : ""}`
          : "Voice assistant preparing..."}
      </p>

      <form className="form" onSubmit={handleDescribeImage}>
        <div className="field">
          <label htmlFor="bemyeyes-image">Photo (JPG or PNG, max 5 MB)</label>
          <input
            ref={fileInputRef}
            id="bemyeyes-image"
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            onChange={handleFileChange}
          />
        </div>

        <BigButton
          type="button"
          label={selectedFile ? `Selected: ${selectedFile.name}` : "Choose or Capture Photo"}
          icon="📷"
          variant="secondary"
          onClick={() => fileInputRef.current?.click()}
        />

        {previewUrl && (
          <img
            src={previewUrl}
            alt="Selected preview for Be My Eyes"
            style={{ maxWidth: "100%", maxHeight: "240px", borderRadius: "8px" }}
          />
        )}

        <div className="field">
          <label htmlFor="bemyeyes-question">Optional question about photo</label>
          <input
            id="bemyeyes-question"
            type="text"
            placeholder="What is in front of me?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </div>

        <BigButton
          type="submit"
          label={busy ? "Analyzing..." : "Describe Image"}
          icon="👁️"
          disabled={busy}
        />
      </form>

      {description && (
        <section aria-live="polite">
          <p>{description}</p>
          <BigButton
            type="button"
            label="Speak Description Again"
            icon="🔊"
            variant="secondary"
            onClick={runSpeakCurrentText}
          />
        </section>
      )}

      <form className="form" onSubmit={handleAskFollowUp}>
        <div className="field">
          <label htmlFor="bemyeyes-followup">Ask Umeed Assistant</label>
          <input
            id="bemyeyes-followup"
            type="text"
            placeholder="Ask a follow-up question..."
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
          />
        </div>
        <BigButton
          type="submit"
          label="Ask & Speak"
          icon="💬"
          variant="secondary"
          disabled={busy}
        />
      </form>

      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}

      <BigButton
        label="Back to Home"
        icon="🏠"
        variant="secondary"
        onClick={() => {
          stopBrowserSpeech();
          audioRef.current?.pause();
          onNavigate("home");
        }}
      />
    </main>
  );
}