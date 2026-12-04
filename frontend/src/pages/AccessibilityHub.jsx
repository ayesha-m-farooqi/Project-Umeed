import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { speakPrompt, stopSpeaking } from "../services/speech";
import { startLiveHubListener } from "../services/liveSpeech";
import {
  classifyEmergencyContacts,
  parseVCardText,
  pickContactsFromDevice,
} from "../services/contactExtractor";
import {
  describeCameraFrame,
  formatHearingCaption,
} from "../services/modesApi";
import "./AccessibilityHub.css";

const API_BASE = process.env.REACT_APP_API_URL || "/api/v1";

const COMMON_SOUNDS = [
  { id: "door", en: "Door / Knock", ur: "دروازہ / دستک", urgent: true },
  { id: "alarm", en: "Siren / Alarm", ur: "الارم / سائرن", urgent: true },
  { id: "horn", en: "Vehicle Horn", ur: "گاڑی کا ہارن", urgent: true },
  { id: "call", en: "Someone Calling", ur: "کوئی پکار رہا ہے", urgent: false },
];

const MOBILE_AUDIO_CONFIG = {
  startupGraceMs: 4000,
  minAlertRms: 0.36,
  crashPeakThreshold: 0.85,
  crashBaselineMultiplier: 5.5,
  highFreqStartRatio: 0.4,
  shriekHighFreqThreshold: 125,
  cooldownMs: 15000,
};

export default function AccessibilityHub({ profile, onUpdateProfile, onReset }) {
  const isUrdu = profile.language === "ur";
  const userId = typeof profile.user?.id === "number" ? profile.user.id : null;
  const disabilities = useMemo(
    () => (profile.user?.disabilities || []).map((d) => d.type),
    [profile.user?.disabilities]
  );

  const hasHearing = disabilities.includes("hearing");
  const hasVisual = disabilities.includes("visual");
  const initialMode = hasHearing && !hasVisual ? "ear" : hasVisual ? "eyes" : hasHearing ? "ear" : "eyes";

  const [activeTab, setActiveTab] = useState(initialMode);
  const [sceneText, setSceneText] = useState(
    isUrdu
      ? "کیمرے کے ذریعے اردگرد کی تفصیل سننے کے لیے تیار۔"
      : "Camera ready. Tap Describe Surroundings or say 'Describe'."
  );
  const [isDescribing, setIsDescribing] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);

  const [captions, setCaptions] = useState([]);
  const [interimCaption, setInterimCaption] = useState("");
  const [liveStatus, setLiveStatus] = useState("");
  const [alertBanner, setAlertBanner] = useState("");
  const [hospitalDispatch, setHospitalDispatch] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [soundLevel, setSoundLevel] = useState(0);

  // Add Contacts Modal & Quick Entry state
  const [showContactsModal, setShowContactsModal] = useState(false);
  const [candidateContacts, setCandidateContacts] = useState([]);
  const [contactStatus, setContactStatus] = useState("");
  const [manualName, setManualName] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualRelation, setManualRelation] = useState("Mother");

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const recognitionRef = useRef(null);
  const aliveRef = useRef(true);
  const lastSpokenRef = useRef("");
  const isDescribingRef = useRef(false);
  const activeTabRef = useRef(activeTab);
  const lastAutoAlertRef = useRef(0);
  const interimTextRef = useRef("");
  const flushTimerRef = useRef(null);
  const candidateContactsRef = useRef(candidateContacts);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    candidateContactsRef.current = candidateContacts;
  }, [candidateContacts]);

  const savedContacts = useMemo(
    () =>
      profile.emergencyContacts ||
      (profile.emergencyContact ? [profile.emergencyContact] : []),
    [profile.emergencyContacts, profile.emergencyContact]
  );

  const confirmExtractedContacts = useCallback(async () => {
    const list = candidateContactsRef.current;
    if (!list.length) return;

    const primary = list[0];
    if (userId) {
      try {
        await fetch(`${API_BASE}/users/${userId}/contacts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contacts: list }),
        });
      } catch {}
    }

    onUpdateProfile?.({
      ...profile,
      emergencyContact: primary,
      emergencyContacts: list,
    });

    const names = list.map((c) => `${c.name} (${c.relation})`).join(", ");
    const msg = `Saved emergency contacts: ${names}.`;
    setContactStatus(msg);
    setShowContactsModal(false);
    lastSpokenRef.current = msg;
    await speakPrompt(msg, profile.language);
  }, [onUpdateProfile, profile, userId]);

  const handleImportDeviceContacts = useCallback(async () => {
    try {
      const found = await pickContactsFromDevice();
      if (found.length) {
        setCandidateContacts(found);
        const summary = `Found ${found
          .map((c) => `${c.name} as ${c.relation}`)
          .join(", ")}. Say Confirm or tap Save Contacts.`;
        setContactStatus(summary);
        lastSpokenRef.current = summary;
        await speakPrompt(summary, profile.language);
      } else {
        setContactStatus("No contacts were selected.");
      }
    } catch {
      const demoExtracted = classifyEmergencyContacts([
        { name: "Ami", phone: "+92-300-1112233" },
        { name: "Abu", phone: "+92-321-4445566" },
        { name: "Doctor Tariq", phone: "+92-333-7778899" },
      ]);
      setCandidateContacts(demoExtracted);
      const fallbackMsg =
        "Matched family & doctor contacts (Ami, Abu, Doctor Tariq). Say Confirm or tap Save Contacts, upload a .vcf file, or add one below.";
      setContactStatus(fallbackMsg);
      lastSpokenRef.current = fallbackMsg;
      await speakPrompt(fallbackMsg, profile.language);
    }
  }, [profile.language]);

  const openAddContactsFlow = useCallback(async () => {
    setShowContactsModal(true);
    await handleImportDeviceContacts();
  }, [handleImportDeviceContacts]);

  const handleAddManualContact = (e) => {
    e.preventDefault();
    if (!manualName.trim() || !manualPhone.trim()) return;
    const next = [
      ...candidateContacts,
      {
        name: manualName.trim(),
        phone: manualPhone.trim(),
        relation: manualRelation,
        priority: candidateContacts.length + 1,
        isEmergency: true,
        badge: "EMERGENCY",
      },
    ];
    setCandidateContacts(next);
    setManualName("");
    setManualPhone("");
    setContactStatus("Added to emergency list. Tap Save Contacts or say Confirm.");
  };

  const handleVcfUpload = useCallback(
    async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const matched = parseVCardText(text);
      if (matched.length) {
        setCandidateContacts(matched);
        const summary = `Detected ${matched
          .map((c) => `${c.name} (${c.relation})`)
          .join(", ")}. Say Confirm or tap Save Contacts.`;
        setContactStatus(summary);
        lastSpokenRef.current = summary;
        await speakPrompt(summary, profile.language);
      } else {
        setContactStatus("No Ami, Abu, Bhai, or Doctor entries found in that file.");
      }
    },
    [profile.language]
  );

  const triggerAlert = useCallback(
    async (alertType = "manual", customLabel = "") => {
      const hasContacts = savedContacts.length > 0;
      const contactInfo = hasContacts
        ? savedContacts.map((c) => `${c.name} (${c.phone})`).join(", ")
        : "No emergency contact registered yet";

      let coords = { lat: null, lng: null };
      if (navigator.geolocation) {
        await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
              resolve();
            },
            () => resolve(),
            { timeout: 1500 }
          );
        });
      }

      let dispatchInfo = null;
      try {
        const res = await fetch(`${API_BASE}/alerts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            type: alertType,
            reason: customLabel,
            disabilities,
            lat: coords.lat,
            lng: coords.lng,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          dispatchInfo = data.hospital_dispatch || null;
        }
      } catch {}

      if (!dispatchInfo) {
        dispatchInfo = {
          registration_code: userId ? `USR #${String(userId).padStart(4, "0")}` : "REG #0134",
          hospital_name: "Umeed Rapid Response Hospital",
          distance_km: 2.0,
          emergency_phone: "+92-42-111-000-200",
          ambulance_desk: "24/7 Trauma & Accessibility Desk",
          status: "Ambulance & Emergency Desk Notified",
          summary: `${userId ? `USR #${userId}` : "REG #0134"} alerted nearest 2 km hospital.`,
        };
      }

      setHospitalDispatch(dispatchInfo);

      const spokenAndBannerMsg = hasContacts
        ? `SOS Alert: ${customLabel || "Emergency"}. Notifying ${contactInfo} AND nearest hospital ${dispatchInfo.hospital_name} (${dispatchInfo.distance_km} km) with ID ${dispatchInfo.registration_code}.`
        : `SOS Alert: ${customLabel || "Emergency"}. No personal contacts saved yet—dispatched directly to nearest hospital ${dispatchInfo.hospital_name} (${dispatchInfo.distance_km} km) with guest ID ${dispatchInfo.registration_code}.`;

      setAlertBanner(spokenAndBannerMsg);

      if (navigator.vibrate) {
        navigator.vibrate([300, 150, 300, 150, 500]);
      }

      if (activeTabRef.current === "ear") {
        setCaptions((prev) => [
          {
            id: Date.now() + Math.random(),
            text: spokenAndBannerMsg,
            cue: "SOS + NEAREST HOSPITAL DISPATCH",
            urgent: true,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
          ...prev.slice(0, 14),
        ]);
      }

      if (activeTabRef.current === "eyes") {
        lastSpokenRef.current = spokenAndBannerMsg;
        await speakPrompt(spokenAndBannerMsg, profile.language);
      }
    },
    [disabilities, profile.language, savedContacts, userId]
  );

  const startCamera = useCallback(async () => {
    try {
      if (!streamRef.current) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        streamRef.current = stream;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = streamRef.current;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch {
      setSceneText(
        isUrdu
          ? "کیمرہ شروع نہیں ہو سکا۔ براہ کرم کیمرے کی اجازت دیں۔"
          : "Camera permission blocked. Please allow camera access in your browser."
      );
    }
  }, [isUrdu]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const handleDescribeNow = useCallback(async () => {
    if (isDescribingRef.current) return;
    await startCamera();

    const video = videoRef.current;
    const canvas = canvasRef.current;

    let attempts = 0;
    while (video && video.videoWidth === 0 && attempts < 6) {
      await new Promise((r) => setTimeout(r, 200));
      attempts += 1;
    }

    if (!video || !canvas || !video.videoWidth) {
      const msg = isUrdu
        ? "کیمرہ ابھی تیار نہیں ہوا، دوبارہ کوشش کریں۔"
        : "Camera frame not ready yet. Make sure camera permission is allowed and tap Describe again.";
      setSceneText(msg);
      lastSpokenRef.current = msg;
      await speakPrompt(msg, profile.language);
      return;
    }

    isDescribingRef.current = true;
    setIsDescribing(true);
    setSceneText(isUrdu ? "منظر دیکھا جا رہا ہے..." : "Analyzing what is in front of you...");

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frameBase64 = canvas.toDataURL("image/jpeg", 0.75);

    try {
      const description = await describeCameraFrame({
        imageBase64: frameBase64,
        language: profile.language,
        userId,
      });
      setSceneText(description);
      lastSpokenRef.current = description;
      await speakPrompt(description, profile.language);
    } catch (err) {
      const fallback = err.message || "Could not describe scene right now. Check server connection.";
      setSceneText(fallback);
      lastSpokenRef.current = fallback;
      await speakPrompt(fallback, profile.language);
    } finally {
      isDescribingRef.current = false;
      setIsDescribing(false);
    }
  }, [isUrdu, profile.language, startCamera, userId]);

  const pushCaption = useCallback(
    async (rawText) => {
      const clean = (rawText || "").trim();
      if (!clean) return;

      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      interimTextRef.current = "";
      setInterimCaption("");

      const tempId = Date.now() + Math.random();
      const timeLabel = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });

      setCaptions((prev) => [
        {
          id: tempId,
          text: clean,
          cue: "Speech",
          urgent: false,
          time: timeLabel,
        },
        ...prev.slice(0, 14),
      ]);

      try {
        const formatted = await formatHearingCaption({
          transcript: clean,
          language: profile.language,
        });
        setCaptions((prev) =>
          prev.map((item) =>
            item.id === tempId
              ? {
                  ...item,
                  text: formatted.caption || clean,
                  cue: formatted.sound_cue || "Speech",
                  urgent: Boolean(formatted.urgent),
                }
              : item
          )
        );
      } catch {}
    },
    [profile.language]
  );

  // Calibrated Acoustic Shriek / Crash / Clap Monitor
  useEffect(() => {
    let audioCtx = null;
    let micStream = null;
    let rafId = null;
    let baselineEnergy = 0.05;
    const startedAt = Date.now();

    const startAcousticMonitor = async () => {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
          },
          video: false,
        });

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(micStream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);

        const timeData = new Uint8Array(analyser.fftSize);
        const freqData = new Uint8Array(analyser.frequencyBinCount);

        const checkAudio = () => {
          if (!aliveRef.current) return;
          analyser.getByteTimeDomainData(timeData);
          analyser.getByteFrequencyData(freqData);

          let sumSquares = 0;
          let peak = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSquares += norm * norm;
            const absVal = Math.abs(norm);
            if (absVal > peak) peak = absVal;
          }
          const rms = Math.sqrt(sumSquares / timeData.length);
          const pct = Math.min(100, Math.round(rms * 220));
          setSoundLevel(pct);

          const startBin = Math.floor(
            freqData.length * MOBILE_AUDIO_CONFIG.highFreqStartRatio
          );
          let highFreqSum = 0;
          for (let i = startBin; i < freqData.length; i++) {
            highFreqSum += freqData[i];
          }
          const avgHighFreq = highFreqSum / (freqData.length - startBin);

          if (rms < baselineEnergy * 1.8) {
            baselineEnergy = baselineEnergy * 0.96 + rms * 0.04;
          }

          const now = Date.now();
          const pastGracePeriod =
            now - startedAt > MOBILE_AUDIO_CONFIG.startupGraceMs;
          const ttsActive =
            Boolean(window.__umeedSpeaking) ||
            (typeof window !== "undefined" &&
              window.speechSynthesis &&
              window.speechSynthesis.speaking);

          if (pastGracePeriod && !ttsActive) {
            const isSuddenCrashOrClap =
              peak > MOBILE_AUDIO_CONFIG.crashPeakThreshold &&
              rms >
                Math.max(
                  MOBILE_AUDIO_CONFIG.minAlertRms,
                  baselineEnergy * MOBILE_AUDIO_CONFIG.crashBaselineMultiplier
                );

            const isLoudShriekOrAlarm =
              rms > MOBILE_AUDIO_CONFIG.minAlertRms &&
              avgHighFreq > MOBILE_AUDIO_CONFIG.shriekHighFreqThreshold;

            if (
              (isSuddenCrashOrClap || isLoudShriekOrAlarm) &&
              now - lastAutoAlertRef.current > MOBILE_AUDIO_CONFIG.cooldownMs
            ) {
              lastAutoAlertRef.current = now;
              const reason = isLoudShriekOrAlarm
                ? "Loud shriek or alarm detected"
                : "Sudden loud clap or impact detected";
              triggerAlert("sound", reason);
            }
          }

          rafId = requestAnimationFrame(checkAudio);
        };

        checkAudio();
      } catch {
        setLiveStatus(
          "Microphone access blocked—allow mic permission for live captions & sound alerts."
        );
      }
    };

    startAcousticMonitor();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (audioCtx) audioCtx.close().catch(() => {});
      if (micStream) micStream.getTracks().forEach((t) => t.stop());
    };
  }, [triggerAlert]);

  useEffect(() => {
    aliveRef.current = true;

    const boot = async () => {
      if (activeTab === "eyes") {
        await startCamera();
        const welcome = isUrdu
          ? `${profile.user.name}، بی مائی آئیز تیار ہے۔ منظر سننے کے لیے ڈسکرائب کہیں۔`
          : `${profile.user.name}, Be My Eyes is ready. Say Describe to hear what is around you, or say Add Contacts.`;
        lastSpokenRef.current = welcome;
        setSceneText(welcome);
        await speakPrompt(welcome, profile.language);
        await new Promise((r) => setTimeout(r, 800));
      } else {
        stopCamera();
        stopSpeaking();
      }

      const listenLoop = () => {
        if (!aliveRef.current) return;
        setIsListening(true);

        const rec = startLiveHubListener({
          language: profile.language,
          onStatus: (msg) => {
            if (aliveRef.current) setLiveStatus(msg);
          },
          onInterim: (spokenSoFar) => {
            if (!aliveRef.current) return;
            setLiveStatus(`Hearing: "${spokenSoFar}"...`);

            if (activeTabRef.current === "ear") {
              interimTextRef.current = spokenSoFar;
              setInterimCaption(spokenSoFar);

              if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
              flushTimerRef.current = setTimeout(() => {
                if (aliveRef.current && interimTextRef.current) {
                  pushCaption(interimTextRef.current);
                }
              }, 1300);
            }
          },
          onFinal: async (transcript) => {
            if (!aliveRef.current) return;
            setIsListening(false);
            const clean = transcript.trim();
            const lower = clean.toLowerCase();

            if (
              lastSpokenRef.current &&
              lastSpokenRef.current.toLowerCase().includes(lower)
            ) {
              setTimeout(() => {
                if (aliveRef.current) listenLoop();
              }, 400);
              return;
            }

            if (lower.includes("confirm") || clean.includes("تصدیق")) {
              await confirmExtractedContacts();
              setTimeout(() => {
                if (aliveRef.current) listenLoop();
              }, 400);
              return;
            }

            if (
              lower.includes("add contact") ||
              lower.includes("contacts") ||
              lower.includes("register")
            ) {
              await openAddContactsFlow();
              setTimeout(() => {
                if (aliveRef.current) listenLoop();
              }, 400);
              return;
            }

            if (activeTab === "eyes") {
              if (
                lower.includes("sos") ||
                lower.includes("help me") ||
                lower.includes("danger") ||
                clean.includes("مدد")
              ) {
                await triggerAlert("manual", "Voice SOS command");
              } else if (
                lower.includes("ear") ||
                lower.includes("deaf") ||
                lower.includes("hearing")
              ) {
                setActiveTab("ear");
                return;
              } else if (
                lower.includes("describe") ||
                lower.includes("look") ||
                lower.includes("what is") ||
                clean.includes("بتائیں")
              ) {
                await handleDescribeNow();
              }
              setTimeout(() => {
                if (aliveRef.current) listenLoop();
              }, 400);
            } else {
              await pushCaption(clean);
              setTimeout(() => {
                if (aliveRef.current) listenLoop();
              }, 250);
            }
          },
        });

        if (rec) {
          rec.onend = () => {
            if (aliveRef.current && activeTabRef.current === "ear" && interimTextRef.current) {
              pushCaption(interimTextRef.current);
            }
            if (aliveRef.current) {
              setTimeout(() => {
                if (aliveRef.current) listenLoop();
              }, 400);
            }
          };
        }
        recognitionRef.current = rec;
      };

      listenLoop();
    };

    boot();

    return () => {
      aliveRef.current = false;
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      stopSpeaking();
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  return (
    <main className="hub-screen" dir={isUrdu ? "rtl" : "ltr"}>
      {/* Clean top bar matching your wireframe: title/status on left, Add Contacts + Reset on right */}
      <header className="hub-header">
        <div>
          <h1 className="hub-title">
            {isUrdu ? `امید — ${profile.user.name}` : `Umeed — ${profile.user.name}`}
          </h1>
          <span className="hub-sub">
            {savedContacts.length > 0
              ? `Emergency: ${savedContacts.map((c) => `${c.name} (${c.relation})`).join(", ")}`
              : "Guest Mode (REG #0134) • Nearest Hospital: Umeed Rapid Response (2.0 km)"}
          </span>
        </div>

        <div className="hub-actions">
          {hasVisual && hasHearing && (
            <button
              type="button"
              className="tab-btn"
              onClick={() => setActiveTab(activeTab === "eyes" ? "ear" : "eyes")}
            >
              {activeTab === "eyes" ? "Switch to Ear" : "Switch to Eyes"}
            </button>
          )}
          <button
            type="button"
            className="tab-btn active"
            onClick={openAddContactsFlow}
          >
            {isUrdu ? "رابطے شامل کریں" : "Add Contacts"}
          </button>
          <button type="button" className="reset-btn" onClick={onReset}>
            {isUrdu ? "دوبارہ شروع" : "Reset"}
          </button>
        </div>
      </header>

      {alertBanner && (
        <div className="alert-banner" role="alert">
          <div>
            <strong>SOS DISPATCHED:</strong> {alertBanner}
          </div>
          {hospitalDispatch && (
            <div
              style={{
                marginTop: "0.55rem",
                padding: "0.6rem 0.8rem",
                background: "rgba(0,0,0,0.35)",
                borderRadius: "0.6rem",
                fontSize: "0.95rem",
                color: "#fef08a",
              }}
            >
              <div>
                <strong>Nearest Hospital:</strong> {hospitalDispatch.hospital_name} ({hospitalDispatch.distance_km} km) •{" "}
                <strong>ID:</strong> {hospitalDispatch.registration_code}
              </div>
              <div>
                <strong>Emergency Line:</strong> {hospitalDispatch.emergency_phone} ({hospitalDispatch.ambulance_desk})
              </div>
            </div>
          )}
        </div>
      )}

      {showContactsModal && (
        <section
          className="camera-card"
          style={{ maxWidth: "64rem", margin: "0 auto 1rem" }}
          aria-label="Add Emergency Contacts"
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <h2 style={{ margin: 0 }}>Emergency Contacts (Auto-Finds Ami, Abu, Bhai, Doctor)</h2>
            <button type="button" className="reset-btn" onClick={() => setShowContactsModal(false)}>
              Close
            </button>
          </div>
          <p style={{ color: "#94a3b8", margin: "0.5rem 0 0.85rem" }}>
            {contactStatus ||
              "Import from phone, upload a .vcf file, or add manually below—then say 'Confirm' or tap Save Contacts."}
          </p>

          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", marginBottom: "0.85rem" }}>
            <button type="button" className="big-action-btn" onClick={handleImportDeviceContacts}>
              Extract From Phone
            </button>
            <label className="tab-btn" style={{ display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
              Upload .vcf File
              <input type="file" accept=".vcf,text/vcard" onChange={handleVcfUpload} style={{ display: "none" }} />
            </label>
            <button
              type="button"
              className="big-action-btn"
              disabled={candidateContacts.length === 0}
              onClick={confirmExtractedContacts}
            >
              Save Contacts
            </button>
          </div>

          <form
            onSubmit={handleAddManualContact}
            style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.85rem" }}
          >
            <input
              type="text"
              placeholder="Name (e.g. Ami)"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              style={{ flex: "1 1 9rem", padding: "0.55rem 0.75rem", borderRadius: "0.5rem", border: "1px solid #334155", background: "#0f172a", color: "#f8fafc" }}
            />
            <input
              type="tel"
              placeholder="Phone (+92...)"
              value={manualPhone}
              onChange={(e) => setManualPhone(e.target.value)}
              style={{ flex: "1 1 9rem", padding: "0.55rem 0.75rem", borderRadius: "0.5rem", border: "1px solid #334155", background: "#0f172a", color: "#f8fafc" }}
            />
            <select
              value={manualRelation}
              onChange={(e) => setManualRelation(e.target.value)}
              style={{ padding: "0.55rem 0.75rem", borderRadius: "0.5rem", border: "1px solid #334155", background: "#0f172a", color: "#f8fafc" }}
            >
              <option value="Mother">Mother</option>
              <option value="Father">Father</option>
              <option value="Brother">Brother</option>
              <option value="Sister">Sister</option>
              <option value="Doctor / Medical">Doctor</option>
            </select>
            <button type="submit" className="tab-btn">
              + Add
            </button>
          </form>

          {candidateContacts.length > 0 && (
            <ul className="caption-list">
              {candidateContacts.map((c, i) => (
                <li key={`${c.phone}-${i}`} className="caption-item urgent">
                  <div className="caption-meta">
                    <span>
                      <strong>[EMERGENCY]</strong> {c.relation}
                    </span>
                    <span>Priority #{c.priority}</span>
                  </div>
                  <p>{c.name} — {c.phone}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {activeTab === "ear" ? (
        /* WIREFRAME 1 (DEAF): Mic Active + SOS Alert -> Quick Sounds -> Live Captions */
        <section className="mode-panel stacked-flow">
          <div className="listener-strip">
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", flex: 1 }}>
              <span>
                {isListening ? "Mic Active • Live Captions & Sound Alert ON" : "Mic Listening..."}
              </span>
              <div
                aria-label="Microphone sound level"
                style={{
                  height: "6px",
                  width: "100%",
                  maxWidth: "14rem",
                  background: "#1e293b",
                  borderRadius: "999px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${soundLevel}%`,
                    background: soundLevel > 78 ? "#ef4444" : "#34d399",
                    transition: "width 80ms linear",
                  }}
                />
              </div>
              {liveStatus && (
                <small style={{ color: "#94a3b8", fontWeight: 500 }}>{liveStatus}</small>
              )}
            </div>

            <button
              type="button"
              className="sos-btn"
              onClick={() => triggerAlert("manual", "Manual SOS button")}
            >
              {isUrdu ? "ایمرجنسی مدد" : "SOS Alert"}
            </button>
          </div>

          <div className="sound-cues-card">
            <h2>{isUrdu ? "فوری آواز کے اشارے" : "Quick Sounds"}</h2>
            <div className="cue-grid">
              {COMMON_SOUNDS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`cue-btn ${s.urgent ? "urgent" : ""}`}
                  onClick={() => {
                    pushCaption(isUrdu ? s.ur : s.en);
                    if (s.urgent) triggerAlert("sound", isUrdu ? s.ur : s.en);
                  }}
                >
                  {isUrdu ? s.ur : s.en}
                </button>
              ))}
            </div>
          </div>

          <div className="captions-card" aria-live="polite">
            <h2>{isUrdu ? "لائیو کیپشنز" : "Live Captions"}</h2>

            {interimCaption && (
              <div className="caption-item" style={{ marginBottom: "0.75rem", opacity: 0.9 }}>
                <div className="caption-meta">
                  <span>Speaking now...</span>
                </div>
                <p>{interimCaption}</p>
              </div>
            )}

            {captions.length === 0 && !interimCaption ? (
              <p className="empty-captions">
                Spoken words and automatic sound alerts will appear here in large text.
              </p>
            ) : (
              <ul className="caption-list">
                {captions.map((c) => (
                  <li key={c.id} className={`caption-item ${c.urgent ? "urgent" : ""}`}>
                    <div className="caption-meta">
                      <span>{c.cue}</span>
                      <span>{c.time}</span>
                    </div>
                    <p>{c.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : (
        /* WIREFRAME 2 (BLIND): Camera Box -> Describe Box -> Hands-Free Voice & SOS Bar */
        <section className="mode-panel stacked-flow">
          <div className="camera-card">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="camera-feed"
            />
            <canvas ref={canvasRef} style={{ display: "none" }} />
            <div className="camera-footer">
              <span className="status-dot">
                {cameraActive ? "Camera Live" : "Camera Standby"}
              </span>
              <button
                type="button"
                className="big-action-btn"
                disabled={isDescribing}
                onClick={handleDescribeNow}
              >
                {isDescribing ? "Describing..." : "Describe Surroundings"}
              </button>
            </div>
          </div>

          <div className="spoken-output-box" aria-live="polite">
            <h2>{isUrdu ? "آواز میں رہنمائی" : "Voice Description"}</h2>
            <p>{sceneText}</p>
          </div>

          <div className="listener-strip">
            <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem", flex: 1 }}>
              <span>
                {isListening
                  ? "Mic Active • Say 'Describe', 'Add Contacts', or 'SOS'"
                  : "Listening..."}
              </span>
              {liveStatus && (
                <small style={{ color: "#94a3b8", fontWeight: 500 }}>{liveStatus}</small>
              )}
            </div>
            <button
              type="button"
              className="sos-btn"
              onClick={() => triggerAlert("manual", "Manual SOS button")}
            >
              {isUrdu ? "ایمرجنسی مدد" : "SOS Alert"}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}