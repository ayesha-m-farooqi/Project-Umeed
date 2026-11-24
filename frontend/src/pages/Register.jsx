import { useState } from "react";
import BigButton from "../components/BigButton";
import Captions from "../components/Captions";
import { registerUser } from "../api/users";
import useSpeech from "../hooks/useSpeech";

const LANGUAGES = [
  { value: "ur", label: "Urdu" },
  { value: "en", label: "English" },
];

// Values contract ke enum se: visual | hearing | speech | mobility | other
const DISABILITIES = [
  { value: "visual", label: "Visual (blind or low vision)" },
  { value: "hearing", label: "Hearing (deaf or hard of hearing)" },
  { value: "speech", label: "Speech (mute or difficulty speaking)" },
  { value: "mobility", label: "Mobility (limited movement)" },
  { value: "other", label: "Other" },
];

export default function Register({ onNavigate }) {
  const { speak } = useSpeech();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [language, setLanguage] = useState("ur");
  const [disabilityType, setDisabilityType] = useState("visual");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);

  function validate() {
    if (!name.trim()) return "Please enter your name.";
    if (!/^\+\d{10,15}$/.test(phone.trim())) {
      return "Phone must start with plus and country code, for example +923001234567.";
    }
    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const problem = validate();
    if (problem) {
      setError(problem);
      speak(problem);
      return;
    }

    setError("");
    setBusy(true);
    try {
      const user = await registerUser({
        name: name.trim(),
        phone: phone.trim(),
        language,
        disabilities: [{ type: disabilityType, notes: notes.trim() }],
      });
      const message = `Welcome ${user.name}. You are registered.`;
      setCaption(message);
      speak(message);
      setTimeout(() => onNavigate("home"), 1500);
    } catch (err) {
      // Contract: 409 CONFLICT agar phone pehle se registered ho
      const msg =
        err.code === "CONFLICT" ? "This phone number is already registered." : err.message;
      setError(msg);
      speak(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app">
      <h1>Register</h1>
      <Captions text={caption} />

      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="name">Your name</label>
          <input
            id="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="phone">Phone number</label>
          <input
            id="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+923001234567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="language">Language</label>
          <select id="language" value={language} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="disability">Disability type</label>
          <select
            id="disability"
            value={disabilityType}
            onChange={(e) => setDisabilityType(e.target.value)}
          >
            {DISABILITIES.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="notes">Notes (optional)</label>
          <input
            id="notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}

        <BigButton
          type="submit"
          label={busy ? "Registering..." : "Register"}
          icon="✅"
          disabled={busy}
        />
      </form>

      <BigButton label="Home" variant="secondary" onClick={() => onNavigate("home")} />
    </main>
  );
}