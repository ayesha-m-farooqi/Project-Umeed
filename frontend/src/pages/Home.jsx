import { useEffect, useState } from "react";
import BigButton from "../components/BigButton";
import VoiceMenuModal from "../components/VoiceMenuModal";

export default function Home({ onNavigate, initialVoiceOpen = false, onResetMode }) {
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(initialVoiceOpen);

  useEffect(() => {
    setVoiceMenuOpen(initialVoiceOpen);
  }, [initialVoiceOpen]);

  return (
    <main className="app">
      <h1>Project Umeed</h1>

      <BigButton
        label="Voice Options"
        icon="🎙️"
        onClick={() => setVoiceMenuOpen(true)}
      />

      <BigButton
        label="Be My Eyes"
        icon="👁️"
        onClick={() => onNavigate("be-my-eyes")}
      />

      <BigButton
        label="Emergency SOS"
        icon="🚨"
        variant="danger"
        onClick={() => onNavigate("sos")}
      />

      <BigButton
        label="Contacts"
        icon="📞"
        onClick={() => onNavigate("contacts")}
      />

      <BigButton
        label="Register"
        icon="📝"
        variant="secondary"
        onClick={() => onNavigate("register")}
      />

      {onResetMode && (
        <BigButton
          label="Change Text / Voice Mode"
          icon="🔄"
          variant="secondary"
          onClick={onResetMode}
        />
      )}

      <VoiceMenuModal
        isOpen={voiceMenuOpen}
        onClose={() => setVoiceMenuOpen(false)}
        onSelectRoute={(route) => onNavigate(route)}
      />
    </main>
  );
}