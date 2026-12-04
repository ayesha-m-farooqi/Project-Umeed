import { useCallback, useEffect, useRef, useState } from "react";
import { speakPrompt, startVoiceListener, stopSpeaking } from "../services/speech";
import {
  addEmergencyContact,
  extractOnboardingFromSpeech,
  registerUser,
} from "../services/umeedApi";
import "./OnboardingPage.css";

// Matches schema.sql: ('visual','hearing','speech','mobility','other')
const DISABILITY_OPTIONS = [
  { id: "visual", en: "Blind / Visual Support", ur: "نابینا / بصارت میں مدد" },
  { id: "hearing", en: "Deaf / Hearing Support", ur: "سماعت میں مدد" },
];

const STEPS = ["name", "phone", "disability", "contact", "review"];

const WORD_TO_DIGIT = {
  zero: "0", oh: "0", o: "0",
  one: "1", won: "1",
  two: "2", to: "2", too: "2",
  three: "3", tree: "3",
  four: "4", for: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8", ate: "8",
  nine: "9",
};

function extractPhoneFromSpeech(text) {
  let normalized = (text || "").toLowerCase();
  Object.entries(WORD_TO_DIGIT).forEach(([word, digit]) => {
    normalized = normalized.replace(new RegExp(`\\b${word}\\b`, "g"), digit);
  });
  const digits = normalized.replace(/[^\d+]/g, "");
  return digits.length >= 3 ? digits : "";
}

function localSmartExtract(transcript) {
  const clean = (transcript || "").trim();
  const lower = clean.toLowerCase();

  const disabilities = [];
  if (
    lower.includes("blind") ||
    lower.includes("visual") ||
    lower.includes("vision") ||
    clean.includes("نابینا")
  ) {
    disabilities.push("visual");
  }
  if (
    lower.includes("deaf") ||
    lower.includes("hearing") ||
    lower.includes("ear") ||
    clean.includes("سماعت")
  ) {
    disabilities.push("hearing");
  }
  if (lower.includes("both") || clean.includes("دونوں")) {
    disabilities.push("visual", "hearing");
  }

  const phone = extractPhoneFromSpeech(clean);

  // Try matching "my name is X" or first capitalized/spoken words before numbers/keywords
  let name = null;
  const nameMatch = clean.match(/(?:my name is|i am|name is)\s+([a-zA-Z\u0600-\u06FF\s]{2,30}?)(?=,|\bnumber\b|\bphone\b|\bblind\b|\bdeaf\b|\bvisual\b|\bhearing\b|\bcontact\b|\d|$)/i);
  if (nameMatch) {
    name = nameMatch[1].trim();
  } else {
    const firstChunk = clean
      .split(/,|\bnumber\b|\bphone\b|\bblind\b|\bdeaf\b|\bvisual\b|\bhearing\b|\d/i)[0]
      .trim();
    if (firstChunk && firstChunk.length >= 2 && firstChunk.length <= 35) {
      name = firstChunk;
    }
  }

  let contact_name = null;
  let contact_phone = null;
  const contactMatch = clean.match(/(?:emergency\s*)?contact\s+([a-zA-Z\u0600-\u06FF\s]{2,25}?)(?:\s+([\d\s+a-zA-Z]+))?$/i);
  if (contactMatch) {
    contact_name = (contactMatch[1] || "").trim() || null;
    if (contactMatch[2]) {
      contact_phone = extractPhoneFromSpeech(contactMatch[2]) || null;
    }
  }

  return {
    name,
    phone: phone || null,
    disabilities: Array.from(new Set(disabilities)),
    contact_name,
    contact_phone,
  };
}

export default function OnboardingPage({ session, onBack, onComplete }) {
  const isVoiceMode = session.mode === "voice";
  const isUrdu = session.language === "ur";

  const [stepIndex, setStepIndex] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedDisabilities, setSelectedDisabilities] = useState([
    isVoiceMode ? "visual" : "hearing",
  ]);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactRelation, setContactRelation] = useState("Family");

  const [statusText, setStatusText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [extractMode, setExtractMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const recognitionRef = useRef(null);
  const aliveRef = useRef(true);
  const ackPrefixRef = useRef("");
  const lastSpokenRef = useRef("");
  const currentStep = STEPS[stepIndex];

  const getStepPrompt = useCallback(
    (step) => {
      if (isUrdu) {
        switch (step) {
          case "name":
            return "رجسٹریشن صفحہ کھل گیا ہے۔ اپنا نام بتائیں، یا ایک ساتھ ساری تفصیل بولنے کے لیے مکمل بولیں کہیں۔";
          case "phone":
            return "اب اپنا فون نمبر بتائیں۔";
          case "disability":
            return "بصارت میں مدد، سماعت میں مدد، یا دونوں کہیں۔";
          case "contact":
            return "ایمرجنسی رابطے کا نام اور فون نمبر بتائیں۔";
          case "review":
            return "محفوظ کرنے کے لیے ہاں یا کنفرم کہیں۔";
          default:
            return "";
        }
      }

      switch (step) {
        case "name":
          return "Registration page is open. Say your name, or say 'speak all' to tell everything at once.";
        case "phone":
          return "Now say your phone number.";
        case "disability":
          return "Say blind or visual, deaf or hearing, or both.";
        case "contact":
          return "Say your emergency contact's name and phone number.";
        case "review":
          return "Say confirm or yes to save and continue.";
        default:
          return "";
      }
    },
    [isUrdu]
  );

  const isEchoOfAssistant = useCallback((transcript) => {
    const spoken = (lastSpokenRef.current || "").toLowerCase().trim();
    const heard = (transcript || "").toLowerCase().trim();
    if (!spoken || !heard) return false;
    if (spoken.includes(heard) || heard.includes(spoken)) return true;

    const spokenWords = new Set(spoken.split(/\s+/).filter((w) => w.length > 2));
    const heardWords = heard.split(/\s+/).filter((w) => w.length > 2);
    if (heardWords.length === 0) return false;

    const overlap = heardWords.filter((w) => spokenWords.has(w)).length;
    return overlap / heardWords.length >= 0.65;
  }, []);

  const handleSmartExtract = useCallback(
    async (transcript) => {
      let extracted = null;
      try {
        extracted = await extractOnboardingFromSpeech({
          transcript,
          language: session.language,
        });
      } catch {
        // Fallback locally if backend route isn't added yet or returns 404/error
        extracted = localSmartExtract(transcript);
      }

      if (extracted?.name) setName(extracted.name);
      if (extracted?.phone) setPhone(extracted.phone);
      if (Array.isArray(extracted?.disabilities) && extracted.disabilities.length > 0) {
        const valid = extracted.disabilities.filter((d) => d === "visual" || d === "hearing");
        if (valid.length > 0) setSelectedDisabilities(valid);
      }
      if (extracted?.contact_name) setContactName(extracted.contact_name);
      if (extracted?.contact_phone) setContactPhone(extracted.contact_phone);

      setExtractMode(false);
      setStepIndex(4);
      ackPrefixRef.current = isUrdu
        ? "میں نے آپ کی تفصیلات بھر دی ہیں۔ محفوظ کرنے کے لیے ہاں کہیں۔ "
        : "I filled in your details. Say yes or confirm to save. ";
    },
    [isUrdu, session.language]
  );

  const submitProfile = useCallback(async () => {
    const finalName = name.trim();
    const finalPhone = phone.trim();
    const finalContactName = contactName.trim();
    const finalContactPhone = contactPhone.trim();

    if (!finalName || !finalPhone) {
      setErrorMsg("Please provide both your name and phone number.");
      setStepIndex(0);
      return;
    }

    setErrorMsg("");
    setSubmitting(true);
    stopSpeaking();
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.abort();
    }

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

    if (userResult.validationError) {
      setSubmitting(false);
      setErrorMsg(`Backend rejected registration: ${userResult.validationError}`);
      return;
    }

    let savedContact = null;
    if (finalContactName && finalContactPhone) {
      if (userResult.savedToBackend) {
        const contactResult = await addEmergencyContact(userResult.user.id, {
          name: finalContactName,
          phone: finalContactPhone,
          relation: contactRelation.trim() || "Family",
          priority: 1,
        });
        savedContact = contactResult.contact;
      } else {
        savedContact = {
          id: Date.now(),
          name: finalContactName,
          phone: finalContactPhone,
          relation: contactRelation.trim() || "Family",
          priority: 1,
        };
      }
    }

    setSubmitting(false);
    onComplete({
      ...session,
      user: userResult.user,
      emergencyContact: savedContact,
      backendSynced: userResult.savedToBackend,
    });
  }, [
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
  ]);

  const parseVoiceForStep = useCallback(
    (step, rawTranscript) => {
      const clean = rawTranscript.trim();
      const lower = clean.toLowerCase();

      if (
        lower.includes("speak all") ||
        lower.includes("fill all") ||
        lower.includes("everything") ||
        clean.includes("مکمل")
      ) {
        return { startAllAtOnce: true };
      }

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
        return {
          retrySpeech: isUrdu
            ? "نام سمجھ نہیں آیا، دوبارہ کہیں۔"
            : "I didn't catch your name. Please say it again.",
        };
      }

      if (step === "phone") {
        const digits = extractPhoneFromSpeech(clean);
        if (digits) {
          setPhone(digits);
          ackPrefixRef.current = isUrdu ? "نمبر نوٹ کر لیا ہے۔ " : "Number noted. ";
          return { advance: true };
        }
        return {
          retrySpeech: isUrdu
            ? "فون نمبر سمجھ نہیں آیا، دوبارہ نمبر بولیں۔"
            : "I didn't catch the number. Say it again or type it in the box.",
        };
      }

      if (step === "disability") {
        const next = [];
        if (
          lower.includes("blind") ||
          lower.includes("visual") ||
          lower.includes("vision") ||
          clean.includes("نابینا")
        ) {
          next.push("visual");
        }
        if (
          lower.includes("deaf") ||
          lower.includes("hearing") ||
          lower.includes("ear") ||
          clean.includes("سماعت")
        ) {
          next.push("hearing");
        }
        if (lower.includes("both") || clean.includes("دونوں")) {
          next.push("visual", "hearing");
        }
        if (next.length > 0) {
          setSelectedDisabilities(Array.from(new Set(next)));
          ackPrefixRef.current = isUrdu ? "ٹھیک ہے۔ " : "Understood. ";
          return { advance: true };
        }
        return {
          retrySpeech: isUrdu
            ? "بصارت، سماعت، یا دونوں کہیں۔"
            : "Please say visual, hearing, or both.",
        };
      }

      if (step === "contact") {
        const digits = extractPhoneFromSpeech(clean);
        const wordsOnly = clean
          .replace(/[\d+\-()]/g, " ")
          .replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|number|phone|is|and|contact|emergency|my|the)\b/gi, " ")
          .replace(/\s+/g, " ")
          .trim();

        const updatedName = wordsOnly || contactName;
        const updatedPhone = digits || contactPhone;

        if (wordsOnly) setContactName(wordsOnly);
        if (digits) setContactPhone(digits);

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

  const runContinuousVoiceLoop = useCallback(
    async (customSpokenText = null) => {
      if (!isVoiceMode || !aliveRef.current || submitting) return;

      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      }
      setIsListening(false);

      const prefix = ackPrefixRef.current;
      ackPrefixRef.current = "";
      const spokenMessage = customSpokenText || `${prefix}${getStepPrompt(currentStep)}`;
      lastSpokenRef.current = spokenMessage;

      setStatusText(spokenMessage);
      await speakPrompt(spokenMessage, session.language);

      await new Promise((r) => setTimeout(r, 750));
      if (!aliveRef.current || submitting) return;

      const listenContinuously = () => {
        if (!aliveRef.current || submitting) return;
        setIsListening(true);

        const rec = startVoiceListener({
          language: session.language,
          onStatus: (msg) => {
            if (aliveRef.current) setStatusText(msg);
          },
          onResult: async (transcript) => {
            if (!aliveRef.current) return;
            setIsListening(false);

            if (isEchoOfAssistant(transcript)) {
              setTimeout(() => {
                if (aliveRef.current) listenContinuously();
              }, 350);
              return;
            }

            if (extractMode) {
              await handleSmartExtract(transcript);
              runContinuousVoiceLoop();
              return;
            }

            const outcome = parseVoiceForStep(currentStep, transcript);
            if (outcome.startAllAtOnce) {
              setExtractMode(true);
              runContinuousVoiceLoop(
                isUrdu
                  ? "اب اپنا نام، نمبر، ضرورت اور ایمرجنسی رابطہ ایک ساتھ بولیں۔"
                  : "Go ahead—say your name, phone number, need, and emergency contact all together."
              );
              return;
            }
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

        if (rec) {
          rec.onend = () => {
            if (aliveRef.current && !submitting) {
              setTimeout(() => {
                if (aliveRef.current) listenContinuously();
              }, 400);
            }
          };
        }

        recognitionRef.current = rec;
      };

      listenContinuously();
    },
    [
      currentStep,
      extractMode,
      getStepPrompt,
      handleSmartExtract,
      isEchoOfAssistant,
      isUrdu,
      isVoiceMode,
      parseVoiceForStep,
      session.language,
      submitting,
      submitProfile,
    ]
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
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setExtractMode(true);
                if (isVoiceMode) {
                  runContinuousVoiceLoop(
                    isUrdu
                      ? "اپنا نام، فون نمبر، ضرورت اور ایمرجنسی رابطہ ایک ساتھ بولیں۔"
                      : "Say your name, phone number, need, and emergency contact all at once."
                  );
                } else {
                  setStatusText(
                    "Type or speak everything at once: e.g. 'Ayesha, 03001234567, visual, contact Ammi 03219876543'"
                  );
                }
              }}
            >
              {isUrdu ? "سب ایک ساتھ بولیں" : "Speak All at Once"}
            </button>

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
                autoComplete="name"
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
                autoComplete="tel"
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