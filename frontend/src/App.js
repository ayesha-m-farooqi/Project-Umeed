import { useState } from "react";
import BigButton from "./components/BigButton";
import VoiceButton from "./components/VoiceButton";
import Captions from "./components/Captions";
import { getContacts, callContact } from "./api/contacts";

export default function App() {
  const [caption, setCaption] = useState("");

  async function handleCall() {
    const contacts = await getContacts(1);
    const first = contacts[0];
    const { dial } = await callContact(1, first.id);
    setCaption(`Calling ${first.name}... (${dial})`);
    // Real use mein: window.location.href = dial;
  }

  return (
    <main className="app">
      <h1>Project Umeed: component test</h1>
      <Captions text={caption} />
      <VoiceButton onResult={setCaption} lang="en-US" />
      <BigButton label="Call Ammi" icon="📞" onClick={handleCall} />
      <BigButton
        label="SOS"
        icon="🚨"
        variant="danger"
        onClick={() => setCaption("SOS pressed (demo only)")}
      />
      <BigButton label="Home" variant="secondary" onClick={() => setCaption("Home")} />
    </main>
  );
}