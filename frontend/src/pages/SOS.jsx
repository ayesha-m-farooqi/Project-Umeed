import { useEffect, useState } from "react";
import BigButton from "../components/BigButton";
import VoiceButton from "../components/VoiceButton";
import Captions from "../components/Captions";
import AlertBanner from "../components/AlertBanner";
import { createAlert, cancelAlert, confirmAlert } from "../api/alerts";
import { getUserId } from "../api/client";
import useSpeech from "../hooks/useSpeech";

// Location na mile to demo coordinates (Lahore) istemal hote hain.
function getLocation() {
  const fallback = { lat: 31.52, lng: 74.35 };
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), 4000);
    if (!navigator.geolocation) return resolve(fallback);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
      { timeout: 3000 }
    );
  });
}

// "I am not okay" par cancel nahi hona chahiye.
function isOkayPhrase(text) {
  const t = text.toLowerCase();
  if (/\b(not|no)\b/.test(t)) return false;
  return /(i am okay|i'm okay|i am fine|i'm fine|okay|fine|cancel|stop)/.test(t);
}

export default function SOS({ onNavigate }) {
  const userId = getUserId();
  const { speak } = useSpeech();
  const [phase, setPhase] = useState("idle");
  const [alertId, setAlertId] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [caption, setCaption] = useState("");

  // Har second countdown; 0 par bina jawab ke confirm.
  useEffect(() => {
    if (phase !== "countdown") return;
    if (secondsLeft <= 0) {
      confirm();
      return;
    }
    if (secondsLeft === 5) speak("Are you okay? Say I am okay, or tap the button.");
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, secondsLeft]);

  async function startSOS() {
    setPhase("starting");
    try {
      const { lat, lng } = await getLocation();
      const created = await createAlert({ user_id: Number(userId), type: "manual", lat, lng });
      setAlertId(created.id);
      setSecondsLeft(created.countdown_seconds ?? 10);
      setPhase("countdown");

      const msg = "Are you okay? Tap the big button or say I am okay to cancel.";
      setCaption(msg);
      speak(msg);
      navigator.vibrate?.([400, 200, 400, 200, 400]);
    } catch (err) {
      setPhase("error");
      setCaption(`Could not start alert: ${err.message}`);
    }
  }

  async function cancel() {
    setPhase("cancelling");
    try {
      await cancelAlert(alertId);
      const msg = "Alert cancelled. Glad you are okay.";
      setPhase("cancelled");
      setCaption(msg);
      speak(msg);
    } catch (err) {
      setPhase("error");
      setCaption(`Could not cancel: ${err.message}`);
    }
  }

  async function confirm() {
    setPhase("confirming");
    try {
      const res = await confirmAlert(alertId);
      const contacts = res.notified?.contacts?.join(", ") || "your contacts";
      const hospital = res.notified?.hospital;
      const msg = `Help is being notified. Alert sent to ${contacts}${
        hospital ? ` and ${hospital}` : ""
      }.`;
      setPhase("confirmed");
      setCaption(msg);
      speak(msg);
      navigator.vibrate?.([800]);
    } catch (err) {
      setPhase("error");
      setCaption(`Could not send alert: ${err.message}`);
    }
  }

  function reset() {
    setPhase("idle");
    setAlertId(null);
    setCaption("");
  }

  if (!userId) {
    return (
      <main className="app">
        <h1>SOS</h1>
        <p>Please register first.</p>
        <BigButton label="Go to Register" onClick={() => onNavigate("register")} />
        <BigButton label="Home" variant="secondary" onClick={() => onNavigate("home")} />
      </main>
    );
  }

  return (
    <main className="app">
      <h1>SOS</h1>
      <AlertBanner phase={phase} secondsLeft={secondsLeft} />
      <Captions text={caption} />

      {phase === "idle" && (
        <BigButton label="SOS" icon="🚨" variant="danger" onClick={startSOS} />
      )}

      {phase === "countdown" && (
        <>
          <BigButton label="I am okay, cancel" icon="✅" onClick={cancel} />
          <VoiceButton
            label="Say: I am okay"
            onResult={(text) => {
              setCaption(`You said: ${text}`);
              if (isOkayPhrase(text)) cancel();
            }}
          />
        </>
      )}

      {(phase === "cancelled" || phase === "confirmed" || phase === "error") && (
        <BigButton label="Back to SOS" variant="secondary" onClick={reset} />
      )}

      <p className="hint">
        Demo: alert sirf record hota hai. Asli SMS ya ambulance call future work hai.
      </p>
      <BigButton label="Home" variant="secondary" onClick={() => onNavigate("home")} />
    </main>
  );
}