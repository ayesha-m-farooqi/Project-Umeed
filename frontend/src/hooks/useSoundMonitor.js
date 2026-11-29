import { useEffect, useRef, useState } from "react";

export default function useSoundMonitor({
  enabled = false,
  onDistress,
  threshold = 0.02, // RMS 0..1, tune on Day 4
  sustainMs = 50, // must stay loud this long
  cooldownMs = 30000, // ignore new triggers for this long after one fires
}) {
  const [level, setLevel] = useState(0); // for a calibration meter
  const [error, setError] = useState(null);
  const callback = useRef(onDistress);

  useEffect(() => {
    callback.current = onDistress;
  }, [onDistress]);

  useEffect(() => {
    if (!enabled) return undefined;

    let stream, ctx, timer;
    let stopped = false;
    let loudSince = null;
    let blockedUntil = 0;
    let lastUi = 0;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        await ctx.resume();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Float32Array(analyser.fftSize);

        timer = setInterval(() => {
          analyser.getFloatTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
          const rms = Math.sqrt(sum / data.length);
          const now = Date.now();

          if (now - lastUi > 200) {
            setLevel(rms);
            lastUi = now;
          }

          if (rms > threshold && now > blockedUntil) {
            if (loudSince === null) loudSince = now;
            if (now - loudSince >= sustainMs) {
              blockedUntil = now + cooldownMs;
              loudSince = null;
              callback.current?.();
            }
          } else if (rms <= threshold) {
            loudSince = null;
          }
        }, 50);
      } catch (e) {
        setError(
          e.name === "NotAllowedError"
            ? "Microphone permission was denied."
            : "Could not start the microphone."
        );
      }
    })();

    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
    };
  }, [enabled, threshold, sustainMs, cooldownMs]);

  return { level, error };
}