import { useEffect, useState } from "react";
import BigButton from "../components/BigButton";
import VoiceButton from "../components/VoiceButton";
import Captions from "../components/Captions";
import { getContacts, callContact } from "../api/contacts";
import { getUserId } from "../api/client";
import useSpeech from "../hooks/useSpeech";
import useVoiceCommand from "../hooks/useVoiceCommand";

export default function Contacts({ onNavigate }) {
  const userId = getUserId();
  const { speak } = useSpeech();
  const [contacts, setContacts] = useState([]);
  const [status, setStatus] = useState(userId ? "loading" : "no-user");
  const [caption, setCaption] = useState("");

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    async function load() {
      try {
        const data = await getContacts(userId);
        if (!cancelled) {
          setContacts(data);
          setStatus("ready");
        }
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          setCaption(err.message);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  async function callByContact(contact) {
    const message = `Calling ${contact.name}`;
    setCaption(message);
    speak(message);
    try {
      // Contract: POST /users/{id}/contacts/{contact_id}/call -> { dial: "tel:+92..." }
      const { dial } = await callContact(userId, contact.id);
      setCaption(`${message} (${dial})`);
      window.location.href = dial; // phone par dialler khulta hai
    } catch (err) {
      setCaption(`Could not call: ${err.message}`);
    }
  }

  const handleTranscript = useVoiceCommand({
    contacts,
    onCall: callByContact,
    onNavigate,
    onNotFound: (target) => {
      const message = `I could not find a contact named ${target}.`;
      setCaption(message);
      speak(message);
    },
    onUnknown: (text) => {
      const message = `I heard ${text}. Try saying: call Ammi.`;
      setCaption(message);
      speak(message);
    },
  });

  return (
    <main className="app">
      <h1>Contacts</h1>
      <Captions text={caption} />

      <VoiceButton
        label="Say a command"
        onResult={(text) => {
          setCaption(`You said: ${text}`);
          handleTranscript(text);
        }}
      />
      <p className="hint">Try saying: "call Ammi"</p>

      {status === "no-user" && (
        <>
          <p>Please register first.</p>
          <BigButton label="Go to Register" onClick={() => onNavigate("register")} />
        </>
      )}
      {status === "loading" && <p>Loading contacts...</p>}
      {status === "error" && (
        <p className="error-text" role="alert">
          Could not load contacts.
        </p>
      )}
      {status === "ready" && contacts.length === 0 && <p>No contacts yet.</p>}

      {status === "ready" &&
        contacts.map((c) => (
          <section key={c.id} className="contact-card" aria-label={`Contact ${c.name}`}>
            <div className="contact-card__meta">
              {c.relation} · priority {c.priority}
            </div>
            <BigButton label={`Call ${c.name}`} icon="📞" onClick={() => callByContact(c)} />
          </section>
        ))}

      <BigButton label="Home" variant="secondary" onClick={() => onNavigate("home")} />
    </main>
  );
}