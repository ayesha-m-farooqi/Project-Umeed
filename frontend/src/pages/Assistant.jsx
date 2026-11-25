import { useState } from "react";
import BigButton from "../components/BigButton";
import VoiceButton from "../components/VoiceButton";
import Captions from "../components/Captions";
import { chat, describeImage } from "../api/assistant";
import { getUserId } from "../api/client";
import useSpeech from "../hooks/useSpeech";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // contract: max 5 MB

export default function Assistant({ onNavigate }) {
  const userId = getUserId();
  const { play } = useSpeech();
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(text) {
    setCaption(`You: ${text}`);
    setBusy(true);
    try {
      const res = await chat(Number(userId), text, true);
      setCaption(res.text);
      play(res.audio_url, res.text);
    } catch (err) {
      setCaption(`Sorry, something went wrong: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleImage(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // wahi photo dobara chunne ke liye
    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setCaption("Please choose a JPG or PNG photo.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setCaption("This photo is too large. Maximum size is 5 MB.");
      return;
    }

    setCaption("Looking at the photo...");
    setBusy(true);
    try {
      const res = await describeImage(Number(userId), file);
      setCaption(res.text);
      play(res.audio_url, res.text);
    } catch (err) {
      setCaption(`Sorry, I could not describe the photo: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  if (!userId) {
    return (
      <main className="app">
        <h1>Assistant</h1>
        <p>Please register first.</p>
        <BigButton label="Go to Register" onClick={() => onNavigate("register")} />
        <BigButton label="Home" variant="secondary" onClick={() => onNavigate("home")} />
      </main>
    );
  }

  return (
    <main className="app">
      <h1>Assistant</h1>
      <Captions text={caption} />

      <VoiceButton label="Ask a question" onResult={ask} />
      <p className="hint">Try saying: "What time is it?"</p>

      <input
        id="photo"
        type="file"
        accept="image/jpeg,image/png"
        capture="environment"
        className="visually-hidden"
        onChange={handleImage}
        disabled={busy}
      />
      <label htmlFor="photo" className="big-button big-button--secondary">
        <span className="big-button__icon" aria-hidden="true">
          📷
        </span>
        <span>Describe a photo</span>
      </label>

      <BigButton label="Home" variant="secondary" onClick={() => onNavigate("home")} />
    </main>
  );
}