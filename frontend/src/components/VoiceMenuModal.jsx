import { useEffect } from "react";
import BigButton from "./BigButton";
import Captions from "./Captions";
import useSpeech from "../hooks/useSpeech";
import useVoiceChoice from "../hooks/useVoiceChoice";

const MENU_PROMPT =
  "Voice mode active. Say Be My Eyes, Emergency SOS, Register, or Contacts.";

export default function VoiceMenuModal({ isOpen, onClose, onSelectRoute }) {
  const { speak, stop } = useSpeech();

  useEffect(() => {
    if (!isOpen) return undefined;
    speak(MENU_PROMPT, "en-US");
    return () => stop();
  }, [isOpen, speak, stop]);

  function choose(route) {
    stop();
    onClose?.();
    onSelectRoute?.(route);
  }

  const { heardText, listening } = useVoiceChoice({
    enabled: isOpen,
    language: "en",
    commands: [
      {
        pattern: /\b(be my eyes?|eyes?|camera|photo|image|describe|see)\b|آنکھ|تصویر/i,
        action: () => choose("be-my-eyes"),
      },
      {
        pattern: /\b(sos|emergency|help|alert|madad|bachao)\b|ہنگامی|مدد/i,
        action: () => choose("sos"),
      },
      {
        pattern: /\b(register|sign up|signup|account)\b|رجسٹر/i,
        action: () => choose("register"),
      },
      {
        pattern: /\b(contacts?|family|call|number)\b|رابطے|نمبر/i,
        action: () => choose("contacts"),
      },
    ],
  });

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice Options"
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.95)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
        zIndex: 1000,
      }}
    >
      <div
        className="app"
        style={{
          width: "100%",
          maxWidth: "480px",
          border: "2px solid #ffd400",
          borderRadius: "12px",
          padding: "1.25rem",
        }}
      >
        <h2>Voice Options</h2>
        <Captions text={MENU_PROMPT} />
        <p aria-live="polite">
          {listening
            ? `Listening hands-free...${heardText ? ` (Heard: "${heardText}")` : ""}`
            : "Say an option or tap below:"}
        </p>

        <BigButton
          label="Be My Eyes"
          icon="👁️"
          onClick={() => choose("be-my-eyes")}
        />
        <BigButton
          label="Emergency SOS"
          icon="🚨"
          variant="danger"
          onClick={() => choose("sos")}
        />
        <BigButton
          label="Register"
          icon="📝"
          variant="secondary"
          onClick={() => choose("register")}
        />
        <BigButton
          label="Contacts"
          icon="📞"
          variant="secondary"
          onClick={() => choose("contacts")}
        />
        <BigButton
          label="Switch to Text Home"
          icon="⌨️"
          variant="secondary"
          onClick={() => {
            stop();
            onClose?.();
          }}
        />
      </div>
    </div>
  );
}