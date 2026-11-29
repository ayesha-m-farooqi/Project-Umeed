import { useCallback, useEffect, useRef, useState } from "react";
import BigButton from "../components/BigButton";
import Captions from "../components/Captions";
import { registerUser } from "../api/users";
import { speak as synthesizeSpeech } from "../api/assistant";
import { BASE_URL, USE_MOCKS } from "../api/client";
import useSpeech from "../hooks/useSpeech";
import useVoiceChoice from "../hooks/useVoiceChoice";

const BACKEND_HOST = (BASE_URL || "http://localhost:8000/api/v1").replace(/\/api\/v1\/?$/, "");

const DISABILITY_OPTIONS = [
  { value: "visual", label: "Visual (blind or low vision)" },
  { value: "hearing", label: "Hearing (deaf or hard of hearing)" },
  { value: "speech", label: "Speech (mute or difficulty speaking)" },
  { value: "mobility", label: "Mobility (limited movement)" },
  { value: "other", label: "Other" },
];

const STEPS = [
  "name",
  "confirm_name",
  "phone",
  "confirm_phone",
  "language",
  "disability",
  "notes",
  "confirm_notes",
  "confirm_submit",
];

const YES_PATTERN =
  /\b(yes|yeah|yep|correct|right|ok|okay|confirm|haan|han|darust|durust|theek|thik|sahi|ہاں|جی|ٹھیک|صحیح|درست)\b|ہاں|جی|ٹھیک|صحیح|درست/i;
const NO_PATTERN =
  /\b(no|nope|wrong|incorrect|change|retry|clear|nahi|nahin|galat|ghalat|نہیں|غلط|تبدیل)\b|نہیں|غلط|تبدیل/i;
const SKIP_PATTERN =
  /\b(skip|next|pass|later|none|no notes|اگلا|آگے)\b|اسکیپ|چھوڑیں|چھوڑو|اگلا|آگے/i;

const NUMBER_WORD_MAP = [
  [/\b(zero|oh|o|sifar)\b|صفر|زیرو/gi, "0"],
  [/\b(one|aik|ek)\b|ایک|ون/gi, "1"],
  [/\b(two|to|too|do)\b|دو|ٹو/gi, "2"],
  [/\b(three|teen)\b|تین|تھری/gi, "3"],
  [/\b(four|for|char)\b|چار|فور/gi, "4"],
  [/\b(five|paanch|panch)\b|پانچ|فائیو/gi, "5"],
  [/\b(six|chay|chhe)\b|چھ|سکس/gi, "6"],
  [/\b(seven|saat)\b|سات|سیون/gi, "7"],
  [/\b(eight|ate|aath)\b|آٹھ|ایٹ/gi, "8"],
  [/\b(nine|nau|no)\b|نو|نائن/gi, "9"],
  [/\b(plus)\b|پلس/gi, "+"],
];

function extractPhoneFromSpeech(raw) {
  if (!raw) return null;
  let converted = raw;
  for (const [pattern, digit] of NUMBER_WORD_MAP) {
    converted = converted.replace(pattern, digit);
  }
  const digits = converted.replace(/[^\d+]/g, "");
  const digitCount = digits.replace(/\D/g, "").length;
  if (digitCount < 7 || digitCount > 15) return null;
  if (digits.startsWith("+")) return digits;
  if (digits.startsWith("92")) return `+${digits}`;
  if (digits.startsWith("0")) return `+92${digits.slice(1)}`;
  return digits;
}

function cleanCandidateName(raw) {
  const cleaned = (raw || "")
    .replace(/^(my name is|name is|i am|this is|میرا نام|نام ہے|میں)\s*/i, "")
    .replace(/[.,!?؟।]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 2) return null;
  if (/^\d+$/.test(cleaned)) return null;
  if (/^(yes|no|ok|okay|skip|next|help|home|back|register|submit|ہاں|نہیں|ٹھیک|ہوم|رجسٹر)$/i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function parseLanguage(raw) {
  const text = (raw || "").toLowerCase();
  if (/\b(urdu)\b|اردو/.test(text)) return "ur";
  if (/\b(english)\b|انگریزی/.test(text)) return "en";
  return null;
}

function parseDisability(raw) {
  const text = (raw || "").toLowerCase();
  if (/\b(visual|blind|low vision)\b|نابینا|بصری/.test(text)) return "visual";
  if (/\b(hearing|deaf)\b|سماعت|بہرا/.test(text)) return "hearing";
  if (/\b(speech|mute)\b|گویائی|گونگا/.test(text)) return "speech";
  if (/\b(mobility)\b|حرکت/.test(text)) return "mobility";
  if (/\b(other)\b|دیگر/.test(text)) return "other";
  return null;
}

export default function Register({ onNavigate, onLanguageChange, language: initialLanguage = "ur" }) {
  const { speak: browserSpeak, stop: stopBrowserSpeech } = useSpeech();

  const [step, setStep] = useState("name");
  const [candidate, setCandidate] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+923001234567");
  const [language, setLanguage] = useState(initialLanguage);
  const [disabilityType, setDisabilityType] = useState("visual");
  const [notes, setNotes] = useState("");
  const [statusText, setStatusText] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [canListen, setCanListen] = useState(false);

  const startedRef = useRef(false);
  const submittingRef = useRef(false);
  const lastTranscriptRef = useRef("");
  const audioRef = useRef(null);
  submittingRef.current = submitting;

  const stopAllAudio = useCallback(() => {
    stopBrowserSpeech();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, [stopBrowserSpeech]);

  const speakAloud = useCallback(
    async (text, lang = language, onDone) => {
      if (!text) {
        onDone?.();
        return;
      }
      stopAllAudio();

      let finished = false;
      const finish = () => {
        if (!finished) {
          finished = true;
          onDone?.();
        }
      };

      const fallbackToBrowserSpeech = () => {
        const locale = lang === "ur" ? "ur-PK" : "en-US";
        const safetyTimer = setTimeout(finish, Math.max(3000, text.length * 85));
        try {
          browserSpeak(text, locale, () => {
            clearTimeout(safetyTimer);
            finish();
          });
        } catch {
          clearTimeout(safetyTimer);
          finish();
        }
      };

      if (!USE_MOCKS) {
        try {
          const ttsRes = await synthesizeSpeech(text, lang);
          const audioUrl = ttsRes?.audio_url;
          if (audioUrl) {
            const fullUrl = audioUrl.startsWith("http")
              ? audioUrl
              : `${BACKEND_HOST}${audioUrl.startsWith("/") ? "" : "/"}${audioUrl}`;
            const audio = new Audio(fullUrl);
            audioRef.current = audio;
            const safetyTimer = setTimeout(finish, Math.max(4000, text.length * 95));
            audio.onended = () => {
              clearTimeout(safetyTimer);
              finish();
            };
            audio.onerror = () => {
              clearTimeout(safetyTimer);
              fallbackToBrowserSpeech();
            };
            await audio.play();
            return;
          }
        } catch {
          // Fall back to browser speechSynthesis if backend TTS is unavailable
        }
      }

      fallbackToBrowserSpeech();
    },
    [browserSpeak, language, stopAllAudio]
  );

  const buildPrompt = useCallback(
    (targetStep, pendingVal = "", lang = language) => {
      if (lang === "ur") {
        switch (targetStep) {
          case "name":
            return "آپ کا نام کیا ہے؟ براہ کرم اپنا نام بتائیں۔";
          case "confirm_name":
            return `میں نے نام ${pendingVal} سنا ہے۔ کیا یہ درست ہے؟ ہاں یا نہیں کہیں۔`;
          case "phone":
            return "آپ کا فون نمبر کیا ہے؟ نمبر بتائیں یا چھوڑنے کے لیے اسکیپ کہیں۔";
          case "confirm_phone":
            return `میں نے فون نمبر ${pendingVal} سنا ہے۔ کیا یہ درست ہے؟ ہاں یا نہیں کہیں۔`;
          case "language":
            return "آپ کون سی زبان چاہتے ہیں؟ اردو یا انگریزی کہیں۔";
          case "disability":
            return "آپ کی معذوری کی قسم کیا ہے؟ بصری، سماعت، گویائی، حرکت، یا دیگر کہیں۔";
          case "notes":
            return "کیا آپ کوئی نوٹ شامل کرنا چاہتے ہیں؟ ورنہ اسکیپ کہیں۔";
          case "confirm_notes":
            return `میں نے نوٹ ${pendingVal} سنا ہے۔ کیا یہ درست ہے؟ ہاں یا نہیں کہیں۔`;
          case "confirm_submit":
            return `نام ${name || "درج نہیں"}، فون ${phone || "درج نہیں"}۔ کیا میں رجسٹر کر دوں؟ ہاں یا رجسٹر کہیں۔`;
          default:
            return "آپ کا نام کیا ہے؟";
        }
      }

      switch (targetStep) {
        case "name":
          return "What is your name? Please say your name.";
        case "confirm_name":
          return `I heard the name ${pendingVal}. Is that correct? Say yes or no.`;
        case "phone":
          return "What is your phone number? Say the number, or say skip.";
        case "confirm_phone":
          return `I heard the phone number ${pendingVal}. Is that correct? Say yes or no.`;
        case "language":
          return "Which language do you prefer? Say Urdu or English.";
        case "disability":
          return "What is your disability type? Say visual, hearing, speech, mobility, or other.";
        case "notes":
          return "Would you like to add any notes? Otherwise say skip.";
        case "confirm_notes":
          return `I heard the note: ${pendingVal}. Is that correct? Say yes or no.`;
        case "confirm_submit":
          return `Name is ${name || "not set"}, phone is ${phone || "not set"}. Should I submit registration? Say yes or register.`;
        default:
          return "What is your name?";
      }
    },
    [language, name, phone]
  );

  const speakPrompt = useCallback(
    (targetStep, pendingVal = "", prefix = "", lang = language) => {
      setCanListen(false);
      const question = buildPrompt(targetStep, pendingVal, lang);
      const fullMessage = prefix ? `${prefix} ${question}` : question;
      setStatusText(fullMessage);
      speakAloud(fullMessage, lang, () => {
        setCanListen(true);
      });
    },
    [buildPrompt, language, speakAloud]
  );

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    speakPrompt("name", "", "", language);
  }, [speakPrompt, language]);

  const submitRegistration = useCallback(async () => {
    if (submittingRef.current) return;
    setError("");

    if (!name.trim()) {
      const msg = language === "ur" ? "نام ضروری ہے۔" : "Name is required.";
      setError(msg);
      setStep("name");
      setCandidate("");
      speakPrompt("name", "", msg, language);
      return;
    }

    setSubmitting(true);
    const savingMsg = language === "ur" ? "رجسٹریشن ہو رہی ہے..." : "Registering...";
    setStatusText(savingMsg);

    try {
      await registerUser({
        name: name.trim(),
        phone: phone.trim() || "+923001234567",
        language,
        disability_type: disabilityType,
        notes: notes.trim(),
      });

      const doneMsg =
        language === "ur"
          ? `${name.trim()}، آپ کی رجسٹریشن مکمل ہو گئی۔`
          : `${name.trim()}, your registration is complete.`;
      setStatusText(doneMsg);
      speakAloud(doneMsg, language);
    } catch (err) {
      const errMsg =
        err?.message ||
        (language === "ur" ? "رجسٹریشن ناکام رہی۔" : "Could not complete registration.");
      setError(errMsg);
      setStatusText(errMsg);
      speakAloud(errMsg, language);
    } finally {
      setSubmitting(false);
    }
  }, [name, phone, language, disabilityType, notes, speakPrompt, speakAloud]);

  const skipCurrentStep = useCallback(() => {
    setCandidate("");
    setError("");
    if (step === "phone" || step === "confirm_phone") {
      const fallbackPhone = phone.trim() || "+923001234567";
      setPhone(fallbackPhone);
      setStep("language");
      speakPrompt(
        "language",
        "",
        language === "ur"
          ? `فون نمبر چھوڑ دیا گیا، ${fallbackPhone} استعمال ہوگا۔`
          : `Phone skipped, keeping ${fallbackPhone}.`,
        language
      );
    } else if (step === "notes" || step === "confirm_notes") {
      setNotes("");
      setStep("confirm_submit");
      speakPrompt(
        "confirm_submit",
        "",
        language === "ur" ? "نوٹ چھوڑ دیا گیا۔" : "Notes skipped.",
        language
      );
    }
  }, [step, phone, language, speakPrompt]);

  const acceptCandidate = useCallback(() => {
    if (step === "confirm_name" && candidate) {
      const confirmed = candidate;
      setName(confirmed);
      setCandidate("");
      setError("");
      setStep("phone");
      speakPrompt(
        "phone",
        "",
        language === "ur" ? `نام ${confirmed} محفوظ ہو گیا۔` : `Name saved as ${confirmed}.`,
        language
      );
    } else if (step === "confirm_phone" && candidate) {
      const confirmed = candidate;
      setPhone(confirmed);
      setCandidate("");
      setError("");
      setStep("language");
      speakPrompt(
        "language",
        "",
        language === "ur"
          ? `فون نمبر ${confirmed} محفوظ ہو گیا۔`
          : `Phone number saved as ${confirmed}.`,
        language
      );
    } else if (step === "confirm_notes" && candidate) {
      const confirmed = candidate;
      setNotes(confirmed);
      setCandidate("");
      setStep("confirm_submit");
      speakPrompt(
        "confirm_submit",
        "",
        language === "ur" ? "نوٹ محفوظ ہو گیا۔" : "Notes saved.",
        language
      );
    } else if (step === "confirm_submit") {
      submitRegistration();
    }
  }, [step, candidate, language, speakPrompt, submitRegistration]);

  const rejectCandidate = useCallback(() => {
    if (step === "confirm_name") {
      setCandidate("");
      setStep("name");
      speakPrompt(
        "name",
        "",
        language === "ur" ? "ٹھیک ہے، نام دوبارہ بتائیں۔" : "Okay, please say your name again.",
        language
      );
    } else if (step === "confirm_phone") {
      setCandidate("");
      setStep("phone");
      speakPrompt(
        "phone",
        "",
        language === "ur" ? "ٹھیک ہے، نمبر دوبارہ بتائیں۔" : "Okay, please say the phone number again.",
        language
      );
    } else if (step === "confirm_notes") {
      setCandidate("");
      setStep("notes");
      speakPrompt(
        "notes",
        "",
        language === "ur" ? "ٹھیک ہے، نوٹ دوبارہ بتائیں۔" : "Okay, please say the notes again.",
        language
      );
    } else if (step === "confirm_submit") {
      setCandidate("");
      setStep("name");
      speakPrompt(
        "name",
        "",
        language === "ur" ? "ٹھیک ہے، شروع سے نام بتائیں۔" : "Okay, let's start over with your name.",
        language
      );
    }
  }, [step, language, speakPrompt]);

  const { heardText, listening } = useVoiceChoice({
    enabled: canListen && !submitting,
    language,
    commands: [
      {
        pattern: /\b(home|back|menu)\b|ہوم|واپس/i,
        action: () => {
          stopAllAudio();
          onNavigate?.("home");
        },
      },
      {
        pattern: /\b(repeat|ask again|speak)\b|دوبارہ پوچھیں|سناؤ/i,
        action: () => speakPrompt(step, candidate, "", language),
      },
    ],
  });

  useEffect(() => {
    const transcript = (heardText || "").trim();
    if (!transcript || !canListen || submittingRef.current) return;
    if (transcript === lastTranscriptRef.current) return;

    if (step === "name") {
      const parsed = cleanCandidateName(transcript);
      if (parsed) {
        lastTranscriptRef.current = transcript;
        setCandidate(parsed);
        setStep("confirm_name");
        speakPrompt("confirm_name", parsed, "", language);
      }
      return;
    }

    if (step === "confirm_name") {
      if (YES_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        acceptCandidate();
      } else if (NO_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        rejectCandidate();
      }
      return;
    }

    if (step === "phone") {
      if (SKIP_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        skipCurrentStep();
        return;
      }
      const normalized = extractPhoneFromSpeech(transcript);
      if (normalized) {
        lastTranscriptRef.current = transcript;
        setCandidate(normalized);
        setStep("confirm_phone");
        speakPrompt("confirm_phone", normalized, "", language);
      }
      return;
    }

    if (step === "confirm_phone") {
      if (SKIP_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        skipCurrentStep();
      } else if (YES_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        acceptCandidate();
      } else if (NO_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        rejectCandidate();
      }
      return;
    }

    if (step === "language") {
      const chosenLang = parseLanguage(transcript);
      if (chosenLang) {
        lastTranscriptRef.current = transcript;
        setLanguage(chosenLang);
        onLanguageChange?.(chosenLang);
        setStep("disability");
        speakPrompt(
          "disability",
          "",
          chosenLang === "ur" ? "زبان اردو منتخب ہو گئی۔" : "Language set to English.",
          chosenLang
        );
      }
      return;
    }

    if (step === "disability") {
      const chosenDisability = parseDisability(transcript);
      if (chosenDisability) {
        lastTranscriptRef.current = transcript;
        setDisabilityType(chosenDisability);
        setStep("notes");
        speakPrompt(
          "notes",
          "",
          language === "ur"
            ? "معذوری کی قسم محفوظ ہو گئی۔"
            : `Disability set to ${chosenDisability}.`,
          language
        );
      }
      return;
    }

    if (step === "notes") {
      if (SKIP_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        skipCurrentStep();
        return;
      }
      const cleanedNote = transcript.trim();
      if (cleanedNote.length >= 2) {
        lastTranscriptRef.current = transcript;
        setCandidate(cleanedNote);
        setStep("confirm_notes");
        speakPrompt("confirm_notes", cleanedNote, "", language);
      }
      return;
    }

    if (step === "confirm_notes") {
      if (SKIP_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        skipCurrentStep();
      } else if (YES_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        acceptCandidate();
      } else if (NO_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        rejectCandidate();
      }
      return;
    }

    if (step === "confirm_submit") {
      if (YES_PATTERN.test(transcript) || /\b(register|submit)\b|رجسٹر/i.test(transcript)) {
        lastTranscriptRef.current = transcript;
        submitRegistration();
      } else if (NO_PATTERN.test(transcript)) {
        lastTranscriptRef.current = transcript;
        rejectCandidate();
      }
    }
  }, [
    heardText,
    canListen,
    step,
    candidate,
    language,
    speakPrompt,
    skipCurrentStep,
    acceptCandidate,
    rejectCandidate,
    submitRegistration,
    onLanguageChange,
  ]);

  function handleFormSubmit(e) {
    e.preventDefault();
    submitRegistration();
  }

  const currentStepIndex = STEPS.indexOf(step);

  return (
    <main className="app">
      <h1>Register</h1>
      <Captions text={statusText || "Captions will appear here"} />

      <p aria-live="polite">
        Step {currentStepIndex + 1} of {STEPS.length} ({step}) —{" "}
        {listening
          ? `Voice assistant listening...${heardText ? ` (Heard: "${heardText}")` : ""}`
          : "Speaking question..."}
      </p>

      {candidate && step.startsWith("confirm_") && (
        <section aria-live="polite">
          <p>
            Pending value to confirm: <strong>{candidate}</strong>
          </p>
          <BigButton
            type="button"
            label="Yes, Correct"
            icon="👍"
            onClick={acceptCandidate}
          />
          <BigButton
            type="button"
            label="No, Try Again"
            icon="👎"
            variant="secondary"
            onClick={rejectCandidate}
          />
        </section>
      )}

      {(step === "phone" || step === "confirm_phone" || step === "notes" || step === "confirm_notes") && (
        <BigButton
          type="button"
          label="Skip This Step"
          icon="⏭️"
          variant="secondary"
          onClick={skipCurrentStep}
        />
      )}

      <BigButton
        type="button"
        label="Speak / Repeat Question"
        icon="🔊"
        variant="secondary"
        onClick={() => speakPrompt(step, candidate, "", language)}
      />

      <form className="form" onSubmit={handleFormSubmit}>
        <div className="field">
          <label htmlFor="register-name">Your name</label>
          <input
            id="register-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="register-phone">Phone number</label>
          <input
            id="register-phone"
            type="tel"
            placeholder="+923001234567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="register-language">Language</label>
          <select
            id="register-language"
            value={language}
            onChange={(e) => {
              const nextLang = e.target.value;
              setLanguage(nextLang);
              onLanguageChange?.(nextLang);
            }}
          >
            <option value="ur">Urdu</option>
            <option value="en">English</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="register-disability">Disability type</label>
          <select
            id="register-disability"
            value={disabilityType}
            onChange={(e) => setDisabilityType(e.target.value)}
          >
            {DISABILITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="register-notes">Notes (optional)</label>
          <input
            id="register-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <BigButton
          type="submit"
          label={submitting ? "Registering..." : "Register"}
          icon="✅"
          disabled={submitting}
        />
      </form>

      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}

      <BigButton
        label="Home"
        icon="🏠"
        variant="secondary"
        onClick={() => {
          stopAllAudio();
          onNavigate?.("home");
        }}
      />
    </main>
  );
}