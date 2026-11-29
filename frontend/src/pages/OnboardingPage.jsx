import { useCallback, useEffect, useRef, useState } from "react";
import { speakPrompt, startVoiceListener, stopSpeaking } from "../services/speech";
import { addEmergencyContact, registerUser } from "../services/umeedApi";
import "./OnboardingPage.css";

const DISABILITY_OPTIONS = [
  { id: "blind", en: "Blind / Low Vision", ur: "نابینا / کم بصارت" },
  { id: "deaf", en: "Deaf / Hard of Hearing", ur: "سماعت سے محروم" },
  { id: "mobility", en: "Mobility Support", ur: "نقل و حرکت میں مدد" },
];

const STEPS = ["name", "phone", "disability", "contact", "review"];

export default function OnboardingPage({ session, onBack, onComplete }) {
  const isVoiceMode = session.mode === "voice";
  const isUrdu = session.language === "ur";

  const [stepIndex, setStepIndex] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedDisabilities, setSelectedDisabilities] = useState([
    isVoiceMode ? "blind" : "deaf",
  ]);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactRelation, setContactRelation] = useState("Family");

  const [statusText, setStatusText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const recognitionRef = useRef(null);
  const aliveRef = useRef(true);
  const ackPrefixRef = useRef(""); // Holds spoken confirmation like "Got it, Ayesha. "
  const currentStep = STEPS[stepIndex];

  const getStepPrompt = useCallback(
    (step) => {
      if (isUrdu) {
        switch (step) {
          case "name":
            return "رجسٹریشن صفحہ کھل گیا ہے۔ براہ کرم اپنا پورا نام بتائیں۔";
          case "phone":
            return "اب اپنا فون نمبر بتائیں۔";
          case "disability":
            return "آپ کو کس مدد کی ضرورت ہے؟ نابینا، سماعت، یا دونوں کہیں۔";
          case "contact":
            return "ایمرجنسی رابطے کے لیے کسی قریبی فرد کا نام اور فون نمبر بتائیں۔";
          case "review":
            return "آپ کی معلومات مکمل ہو گئی ہیں۔ محفوظ کرنے کے لیے ہاں یا کنفرم کہیں۔";
          default:
            return "";
        }
      }

      switch (step) {
        case "name":
          return "Registration page is open. Please say your full name.";
        case "phone":
          return "Now say your phone number.";
        case "disability":
          return "Do you need blind support, deaf support, or both? Say blind, deaf, or both.";
        case "contact":
          return "Say your emergency contact's name and phone number.";
        case "review":
          return "All details are ready. Say confirm or yes to save and continue.";
        default:
          return "";
      }
    },
    [isUrdu]
  );

  const submitProfile = useCallback(
    async (overrideValues = {}) => {
      const finalName = (overrideValues.name ?? name).trim();
      const finalPhone = (overrideValues.phone ?? phone).trim();
      const finalContactName = (overrideValues.contactName ?? contactName).trim();
      const finalContactPhone = (overrideValues.contactPhone ?? contactPhone).trim();

      if (!finalName || !finalPhone) {
        setErrorMsg("Please provide both your name and phone number.");
        setStepIndex(0);
        return;
      }

      setSubmitting(true);
      stopSpeaking();
      recognitionRef.current?.abort();

      if (isVoiceMode) {
        await speakPrompt(
          isUrdu ? "آپ کا پروفائل محفوظ کیا جا رہا ہے۔" : "Saving your profile now.",
          session.language
        );
      }

      const disabilitiesPayload = selectedDisabilities.map((type) => ({
        type,
        notes: `Set during ${session.mode} onboarding`,
      }));

      const userResult = await registerUser({
        name: finalName,
        phone: finalPhone,
        language: session.language,
        disabilities: disabilitiesPayload,
      });

      let savedContact = null;
      if (finalContactName && finalContactPhone) {
        const contactResult = await addEmergencyContact(userResult.user.id, {
          name: finalContactName,
          phone: finalContactPhone,
          relation: contactRelation.trim() || "Family",
          priority: 1,
        });
        savedContact = contactResult.contact;
      }

      setSubmitting(false);
      onComplete({
        ...session,
        user: userResult.user,
        emergencyContact: savedContact,
        backendSynced: userResult.savedToBackend,
      });
    },
    [
      contactName,
      contactPhone,
      contactRelation,
      isUrdu,
      isVoiceMode,
      name,
      onComplete,
      phone,
      selectedDisabilities,
      session,
    ]
  );

  const parseVoiceForStep = useCallback(
    (step, rawTranscript) => {
      const clean = rawTranscript.trim();
      const lower = clean.toLowerCase();

      if (lower.includes("repeat") || clean.includes("دوبارہ")) {
        return { repeat: true };
      }

      if (step === "name") {
        const extracted = clean.replace(/^(my name is|i am|it is|name is)\s+/i, "").trim();
        if (extracted.length >= 2) {
          setName(extracted);
          ackPrefixRef.current = isUrdu ? `ٹھیک ہے ${extracted}۔ ` : `Got it, ${extracted}. `;
          return { advance: true };
        }
        return { retrySpeech: isUrdu ? "نام سمجھ نہیں آیا، دوبارہ کہیں۔" : "I didn't catch your name. Please say it again." };
      }

      if (step === "phone") {
        const digits = clean.replace(/[^\d+]/g, "");
        if (digits.length >= 5) {
          setPhone(digits);
          ackPrefixRef.current = isUrdu ? "نمبر محفوظ ہو گیا۔ " : "Number noted. ";
          return { advance: true };
        }
        return {
          retrySpeech: isUrdu
            ? "فون نمبر واضح نہیں تھا، دوبارہ نمبر بولیں۔"
            : "Please say your phone number clearly with digits.",
        };
      }

      if (step === "disability") {
        const next = [];
        if (lower.includes("blind") || lower.includes("vision") || clean.includes("نابینا")) {
          next.push("blind");
        }
        if (lower.includes("deaf") || lower.includes("ear") || clean.includes("سماعت")) {
          next.push("deaf");
        }
        if (lower.includes("both") || clean.includes("دونوں")) {
          next.push("blind", "deaf");
        }
        if (next.length > 0) {
          setSelectedDisabilities(Array.from(new Set(next)));
          ackPrefixRef.current = isUrdu ? "ٹھیک ہے۔ " : "Understood. ";
          return { advance: true };
        }
        return {
          retrySpeech: isUrdu
            ? "نابینا، سماعت، یا دونوں کہیں۔"
            : "Please say blind, deaf, or both.",
        };
      }

      if (step === "contact") {
        const digits = clean.replace(/[^\d+]/g, "");
        const wordsOnly = clean
          .replace(/[\d+\-()]/g, " ")
          .replace(/\b(number|phone|is|and|contact|emergency|my|the)\b/gi, " ")
          .replace(/\s+/g, " ")
          .trim();

        const updatedName = wordsOnly || contactName;
        const updatedPhone = digits.length >= 5 ? digits : contactPhone;

        if (wordsOnly) setContactName(wordsOnly);
        if (digits.length >= 5) setContactPhone(digits);

        if (updatedName && updatedPhone) {
          ackPrefixRef.current = isUrdu
            ? `${updatedName} کو ایمرجنسی رابطہ بنا دیا ہے۔ `
            : `Added ${updatedName} as emergency contact. `;
          return { advance: true };
        }
        if (updatedName && !updatedPhone) {
          return {
            retrySpeech: isUrdu
              ? `${updatedName} کا فون نمبر بھی بتائیں۔`
              : `Got ${updatedName}. Now say their phone number.`,
          };
        }
        if (!updatedName && updatedPhone) {
          return {
            retrySpeech: isUrdu
              ? "نمبر مل گیا، اب ان کا نام بتائیں۔"
              : "Got the number. Now say their name.",
          };
        }
        return {
          retrySpeech: isUrdu
            ? "ایمرجنسی رابطے کا نام اور فون نمبر بتائیں۔"
            : "Please say your emergency contact's name and phone number.",
        };
      }

      if (step === "review") {
        if (
          lower.includes("confirm") ||
          lower.includes("yes") ||
          lower.includes("save") ||
          lower.includes("ok") ||
          lower.includes("okay") ||
          clean.includes("ٹھیک") ||
          clean.includes("ہاں")
        ) {
          return { submit: true };
        }
        return {
          retrySpeech: isUrdu
            ? "محفوظ کرنے کے لیے ہاں یا کنفرم کہیں۔"
            : "Say yes or confirm to finish registration.",
        };
      }

      return { retrySpeech: "Please try again." };
    },
    [contactName, contactPhone, isUrdu]
  );

  // Continuously speaks the prompt and keeps listening until the step is answered
  const runContinuousVoiceLoop = useCallback(
    async (customSpokenText = null) => {
      if (!isVoiceMode || !aliveRef.current) return;

      recognitionRef.current?.abort();
      setIsListening(false);

      const prefix = ackPrefixRef.current;
      ackPrefixRef.current = "";
      const spokenMessage = customSpokenText || `${prefix}${getStepPrompt(currentStep)}`;

      setStatusText(spokenMessage);
      await speakPrompt(spokenMessage, session.language);

      if (!aliveRef.current) return;

      const listenContinuously = () => {
        if (!aliveRef.current) return;
        setIsListening(true);

        const rec = startVoiceListener({
          language: session.language,
          onStatus: (msg) => {
            if (aliveRef.current) setStatusText(msg);
          },
          onResult: async (transcript) => {
            if (!aliveRef.current) return;
            setIsListening(false);

            const outcome = parseVoiceForStep(currentStep, transcript);
            if (outcome.repeat) {
              runContinuousVoiceLoop();
              return;
            }
            if (outcome.submit) {
              submitProfile();
              return;
            }
            if (outcome.advance) {
              setStepIndex((prev) => Math.min(prev + 1, STEPS.length - 1));
              return;
            }
            if (outcome.retrySpeech) {
              runContinuousVoiceLoop(outcome.retrySpeech);
            }
          },
        });

        // If browser speech recognition stops due to brief silence, restart listening automatically
        if (rec) {
          rec.onend = () => {
            if (aliveRef.current && !submitting) {
              setTimeout(() => {
                if (aliveRef.current) listenContinuously();
              }, 350);
            }
          };
        }

        recognitionRef.current = rec;
      };

      listenContinuously();
    },
    [currentStep, getStepPrompt, isVoiceMode, parseVoiceForStep, session.language, submitting, submitProfile]
  );

  useEffect(() => {
    aliveRef.current = true;

    if (isVoiceMode) {
      runContinuousVoiceLoop();
    } else {
      setStatusText(getStepPrompt(currentStep));
    }

    return () => {
      aliveRef.current = false;
      stopSpeaking();
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      }
    };
  }, [currentStep, getStepPrompt, isVoiceMode, runContinuousVoiceLoop]);

  const toggleDisability = (id) => {
    setSelectedDisabilities((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <main className="onboard-screen" dir={isUrdu ? "rtl" : "ltr"}>
      <header className="onboard-top">
        <button type="button" className="ghost-btn" onClick={onBack}>
          {isUrdu ? "واپس" : "← Mode"}
        </button>

        <span className="mode-pill">
          {session.mode.toUpperCase()} • {isUrdu ? "اردو" : "EN"} • Step {stepIndex + 1}/
          {STEPS.length}
        </span>
      </header>

      <section className="onboard-card">
        <h1 className="onboard-title">
          {isUrdu ? "امید پروفائل سیٹ اپ" : "Umeed Quick Setup"}
        </h1>

        <div className="assistant-banner" role="status" aria-live="polite">
          <p>{statusText}</p>
          {isVoiceMode && (
            <span className={`mic-btn ${isListening ? "active" : ""}`}>
              {isListening
                ? isUrdu
                  ? "سن رہا ہے..."
                  : "Always Listening..."
                : isUrdu
                ? "بول رہا ہے..."
                : "Speaking..."}
            </span>
          )}
        </div>

        {errorMsg && (
          <div className="error-box" role="alert">
            {errorMsg}
          </div>
        )}

        <form
          className="onboard-form"
          onSubmit={(e) => {
            e.preventDefault();
            submitProfile();
          }}
        >
          <div className="field-row">
            <div className={`field-box ${currentStep === "name" ? "highlight" : ""}`}>
              <label htmlFor="umeed-name">{isUrdu ? "آپ کا نام" : "Your Name"}</label>
              <input
                id="umeed-name"
                type="text"
                placeholder={isUrdu ? "مثلاً علی رضا" : "e.g. Ayesha Khan"}
                value={name}
                onFocus={() => setStepIndex(0)}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className={`field-box ${currentStep === "phone" ? "highlight" : ""}`}>
              <label htmlFor="umeed-phone">{isUrdu ? "فون نمبر" : "Phone Number"}</label>
              <input
                id="umeed-phone"
                type="tel"
                placeholder="+92 300 1234567"
                value={phone}
                onFocus={() => setStepIndex(1)}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
          </div>

          <div className={`field-box ${currentStep === "disability" ? "highlight" : ""}`}>
            <span className="field-label">
              {isUrdu ? "مدد کی ضرورت" : "Accessibility Need"}
            </span>
            <div className="chip-group">
              {DISABILITY_OPTIONS.map((opt) => {
                const active = selectedDisabilities.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`chip-btn ${active ? "selected" : ""}`}
                    onClick={() => {
                      setStepIndex(2);
                      toggleDisability(opt.id);
                    }}
                  >
                    {isUrdu ? opt.ur : opt.en}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`field-box ${currentStep === "contact" ? "highlight" : ""}`}>
            <span className="field-label">
              {isUrdu ? "ایمرجنسی رابطہ" : "Emergency Contact"}
            </span>
            <div className="field-row">
              <input
                type="text"
                aria-label="Emergency contact name"
                placeholder={isUrdu ? "رابطے کا نام" : "Contact Name (e.g. Ammi)"}
                value={contactName}
                onFocus={() => setStepIndex(3)}
                onChange={(e) => setContactName(e.target.value)}
              />
              <input
                type="tel"
                aria-label="Emergency contact phone"
                placeholder={isUrdu ? "رابطے کا نمبر" : "Contact Phone"}
                value={contactPhone}
                onFocus={() => setStepIndex(3)}
                onChange={(e) => setContactPhone(e.target.value)}
              />
              <input
                type="text"
                aria-label="Relation"
                placeholder={isUrdu ? "رشتہ" : "Relation"}
                value={contactRelation}
                onChange={(e) => setContactRelation(e.target.value)}
              />
            </div>
          </div>

          <div className="action-bar">
            {stepIndex < STEPS.length - 1 && (
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setStepIndex((i) => Math.min(i + 1, STEPS.length - 1))}
              >
                {isUrdu ? "اگلا قدم" : "Next Step"}
              </button>
            )}

            <button type="submit" className="primary-btn" disabled={submitting}>
              {submitting
                ? isUrdu
                  ? "محفوظ ہو رہا ہے..."
                  : "Saving..."
                : isUrdu
                ? "محفوظ کریں اور جاری رکھیں"
                : "Save & Continue"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}