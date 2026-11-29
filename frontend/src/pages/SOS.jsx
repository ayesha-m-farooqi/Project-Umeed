import { useEffect, useState } from "react";
import BigButton from "../components/BigButton";
import { getUserId } from "../api/client";
import useSosFlow from "../hooks/useSosFlow";
import useSoundMonitor from "../hooks/useSoundMonitor";

const BASE = process.env.REACT_APP_API_URL || "http://localhost:8000/api/v1";

export default function SOS({ onNavigate }) {
  const userId = Number(getUserId()) || 1;
  const [language, setLanguage] = useState(() => localStorage.getItem("language") || "en");
  const sos = useSosFlow({ userId, language });
  const [monitoring, setMonitoring] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const savedLang = localStorage.getItem("language") || "en";
    setLanguage(savedLang);

    fetch(`${BASE}/users/${userId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const lang = data.language || data.user?.language || savedLang;
        setLanguage(lang);
        localStorage.setItem("language", lang);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const { level, error: micError } = useSoundMonitor({
    enabled: monitoring && sos.state === "idle",
    onDistress: () => sos.start("sound"),
  });

  const isUr = language === "ur";

  return (
    <main className="app">
      <h1>{isUr ? "ہنگامی SOS" : "Emergency SOS"}</h1>

      <BigButton
        label={
          monitoring
            ? isUr
              ? "ساؤنڈ مانیٹر بند کریں"
              : "Stop Sound Monitor"
            : isUr
            ? "ساؤنڈ مانیٹر شروع کریں"
            : "Start Sound Monitor"
        }
        icon={monitoring ? "🔇" : "🎙️"}
        variant="secondary"
        onClick={() => setMonitoring((m) => !m)}
      />

      {monitoring && (
        <p>
          {isUr ? "مائیک لیول:" : "Mic level:"} {(level * 100).toFixed(0)}%
        </p>
      )}
      {micError && <p role="alert">{micError}</p>}

      {sos.state === "idle" && (
        <BigButton
          label="SOS"
          icon="🚨"
          variant="danger"
          onClick={() => sos.start("manual")}
        />
      )}

      {sos.state === "pending" && (
        <section aria-live="assertive">
          <h2>
            {isUr
              ? `کیا آپ ٹھیک ہیں؟ (${sos.secondsLeft}s)`
              : `Are you okay? (${sos.secondsLeft}s)`}
          </h2>
          <p>
            {isUr
              ? 'منسوخ کرنے کے لیے "ہاں" کہیں یا نیچے بٹن دبائیں۔'
              : 'Say "yes" or tap the button below to cancel.'}
          </p>
          <BigButton
            label={isUr ? `میں ٹھیک ہوں (${sos.secondsLeft})` : `I'm okay (${sos.secondsLeft})`}
            icon="✅"
            onClick={sos.respondOk}
          />
        </section>
      )}

      {sos.state === "confirming" && (
        <section aria-live="assertive">
          <h2>{isUr ? "اطلاع بھیجی جا رہی ہے..." : "Sending alert..."}</h2>
        </section>
      )}

      {sos.state === "confirmed" && (
        <section aria-live="assertive">
          <h2>{isUr ? "مدد کو اطلاع دی جا رہی ہے" : "Help is being notified"}</h2>
          {sos.notified && <pre>{JSON.stringify(sos.notified, null, 2)}</pre>}
          <BigButton
            label={isUr ? "مکمل" : "Done"}
            icon="👍"
            variant="secondary"
            onClick={sos.reset}
          />
        </section>
      )}

      {sos.state === "cancelled" && (
        <section aria-live="polite">
          <h2>{isUr ? "الرٹ منسوخ کر دیا گیا" : "Alert cancelled"}</h2>
          <BigButton
            label={isUr ? "مکمل" : "Done"}
            icon="👍"
            variant="secondary"
            onClick={sos.reset}
          />
        </section>
      )}

      {sos.state === "error" && (
        <section role="alert">
          <p>{sos.error}</p>
          <BigButton
            label={isUr ? "دوبارہ کوشش کریں" : "Try Again"}
            icon="🔄"
            variant="secondary"
            onClick={sos.reset}
          />
        </section>
      )}

      <BigButton
        label={isUr ? "ہوم پر واپس جائیں" : "Back to Home"}
        icon="🏠"
        variant="secondary"
        onClick={() => onNavigate("home")}
      />
    </main>
  );
}