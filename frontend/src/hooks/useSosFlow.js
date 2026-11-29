import { useCallback, useEffect, useRef, useState } from "react";
import { createAlert, cancelAlert, confirmAlert } from "../api/alerts";

const PHRASES = {
  en: {
    ask: "Are you okay? Say yes, or tap the screen.",
    ok: "Okay. The alert is cancelled.",
    sent: "Help is being notified.",
    fail: "Could not start the alert. Please try again.",
  },
  ur: {
    ask: "کیا آپ ٹھیک ہیں؟ ہاں کہیں، یا اسکرین کو چھوئیں۔",
    ok: "ٹھیک ہے۔ الرٹ منسوخ کر دیا گیا۔",
    sent: "مدد کو اطلاع دی جا رہی ہے۔",
    fail: "الرٹ شروع نہیں ہو سکا۔ دوبارہ کوشش کریں۔",
  },
};

const SR_LANG = { en: "en-US", ur: "ur-PK" };
const OK_WORDS = /\b(yes|yeah|yep|okay|ok|fine|haan|han|theek|thik)\b|ہاں|جی|ٹھیک/i;
const HELP_WORDS = /\b(help|madad|bachao|bachav)\b|مدد|بچاؤ|بچاو/i;

export default function useSosFlow({ userId, language = "en" }) {
  const t = PHRASES[language] || PHRASES.en;
  const [state, setState] = useState("idle"); // idle | pending | confirming | confirmed | cancelled | error
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [notified, setNotified] = useState(null);
  const [error, setError] = useState(null);

  const active = useRef(false);
  const alertId = useRef(null);
  const timer = useRef(null);
  const recognizer = useRef(null);
  const location = useRef({ lat: null, lng: null });

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        location.current = { lat: p.coords.latitude, lng: p.coords.longitude };
      },
      () => {},
      { maximumAge: 300000 }
    );
  }, []);

  const speak = useCallback(
    async (text, onEnd) => {
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          onEnd?.();
        }
      };

      if (language !== "en") {
        const timerId = setTimeout(finish, 2500);
        try {
          const base = process.env.REACT_APP_API_URL || "http://localhost:8000/api/v1";
          const host = base.replace(/\/api\/v1\/?$/, "");
          const res = await fetch(`${base}/assistant/speak`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text, language }),
          });
          const data = await res.json();
          if (data?.audio_url) {
            const audio = new Audio(`${host}${data.audio_url}`);
            audio.onended = () => {
              clearTimeout(timerId);
              finish();
            };
            audio.onerror = () => {
              clearTimeout(timerId);
              finish();
            };
            await audio.play();
            return;
          }
        } catch {
          // Fall back to browser speechSynthesis
        }
        clearTimeout(timerId);
      }

      if (!window.speechSynthesis) {
        finish();
        return;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = SR_LANG[language] || "en-US";
      u.onend = finish;
      u.onerror = finish;
      setTimeout(finish, 3000);
      window.speechSynthesis.speak(u);
    },
    [language]
  );

  const stopListening = useCallback(() => {
    try {
      recognizer.current?.abort();
    } catch {
      /* ignore */
    }
    recognizer.current = null;
  }, []);

  const cleanup = useCallback(() => {
    clearInterval(timer.current);
    stopListening();
    window.speechSynthesis?.cancel();
    navigator.vibrate?.(0);
  }, [stopListening]);

  const confirm = useCallback(async () => {
    if (!active.current) return;
    active.current = false;
    cleanup();
    setState("confirming");
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await confirmAlert(userId, alertId.current);
        setNotified(r.notified);
        setState("confirmed");
        speak(t.sent);
        return;
      } catch (e) {
        if (attempt === 2) {
          setError(e.message);
          setState("error");
        } else {
          await new Promise((res) => setTimeout(res, 500));
        }
      }
    }
  }, [userId, cleanup, speak, t]);

  const respondOk = useCallback(async () => {
    if (!active.current && state !== "confirming") return;
    active.current = false;
    cleanup();
    try {
      await cancelAlert(userId, alertId.current);
      setState("cancelled");
      speak(t.ok);
    } catch (e) {
      setError(e.message);
      setState("error");
    }
  }, [userId, state, cleanup, speak, t]);

  const startListening = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || !active.current) return;

    stopListening();

    const r = new SR();
    r.lang = SR_LANG[language] || "en-US";
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 3;

    r.onresult = (e) => {
      if (!active.current) return;
      const heard = Array.from(e.results)
        .flatMap((res) => Array.from(res).map((alt) => alt.transcript))
        .join(" ");
      if (HELP_WORDS.test(heard)) {
        confirm();
      } else if (OK_WORDS.test(heard)) {
        respondOk();
      }
    };

    r.onend = () => {
      if (active.current) {
        setTimeout(() => {
          if (!active.current) return;
          try {
            r.start();
          } catch {
            /* ignore if already started */
          }
        }, 250);
      }
    };

    r.onerror = (ev) => {
      if (ev?.error === "not-allowed" || ev?.error === "service-not-allowed") {
        stopListening();
      }
    };

    recognizer.current = r;
    try {
      r.start();
    } catch {
      /* ignore */
    }
  }, [language, confirm, respondOk, stopListening]);

  const start = useCallback(
    async (type = "manual") => {
      if (active.current || !userId) return;
      active.current = true;
      setError(null);
      setNotified(null);
      try {
        const a = await createAlert(
          Number(userId),
          type,
          location.current.lat,
          location.current.lng
        );
        alertId.current = a.id;
        let left = a.countdown_seconds || 10;
        setSecondsLeft(left);
        setState("pending");
        navigator.vibrate?.(300);
        speak(t.ask, () => {
          setTimeout(startListening, 200);
        });
        timer.current = setInterval(() => {
          left -= 1;
          setSecondsLeft(left);
          navigator.vibrate?.(300);
          if (left <= 0) {
            clearInterval(timer.current);
            confirm();
          }
        }, 1000);
      } catch (e) {
        active.current = false;
        setError(e.message);
        setState("error");
        speak(t.fail);
      }
    },
    [userId, speak, startListening, confirm, t]
  );

  const reset = useCallback(() => {
    setState("idle");
    setSecondsLeft(0);
    setError(null);
  }, []);

  useEffect(
    () => () => {
      active.current = false;
      cleanup();
    },
    [cleanup]
  );

  return { state, secondsLeft, notified, error, start, respondOk, reset };
}