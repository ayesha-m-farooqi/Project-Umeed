import { useEffect, useRef, useState } from "react";

export default function useVoiceChoice({ enabled, language = "en", commands = [] }) {
  const [heardText, setHeardText] = useState("");
  const [listening, setListening] = useState(false);
  const commandsRef = useRef(commands);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    commandsRef.current = commands;
  }, [commands]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setListening(false);
      return undefined;
    }

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return undefined;

    let stopped = false;
    let recognition = null;
    let restartTimer = null;

    function startRecognizer() {
      if (stopped || !enabledRef.current) return;

      const r = new SR();
      r.lang = language === "ur" ? "ur-PK" : "en-US";
      r.continuous = true;
      r.interimResults = true;
      r.maxAlternatives = 3;

      r.onstart = () => {
        if (!stopped) setListening(true);
      };

      r.onresult = (event) => {
        if (stopped || !enabledRef.current) return;
        const transcript = Array.from(event.results)
          .slice(event.resultIndex)
          .flatMap((res) => Array.from(res).map((alt) => alt.transcript))
          .join(" ")
          .trim();

        if (!transcript) return;
        setHeardText(transcript);

        for (const cmd of commandsRef.current) {
          if (cmd.pattern.test(transcript)) {
            cmd.action();
            return;
          }
        }
      };

      r.onend = () => {
        setListening(false);
        if (!stopped && enabledRef.current) {
          restartTimer = setTimeout(startRecognizer, 250);
        }
      };

      r.onerror = (ev) => {
        if (ev?.error === "not-allowed" || ev?.error === "service-not-allowed") {
          stopped = true;
          setListening(false);
        }
      };

      recognition = r;
      try {
        r.start();
      } catch {
        /* ignore if already started */
      }
    }

    startRecognizer();

    return () => {
      stopped = true;
      clearTimeout(restartTimer);
      try {
        recognition?.abort();
      } catch {
        /* ignore */
      }
      setListening(false);
    };
  }, [enabled, language]);

  return { heardText, listening };
}