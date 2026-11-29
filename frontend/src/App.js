import { useState } from "react";
import ModeSelect from "./pages/ModeSelect";
import Home from "./pages/Home";
import Register from "./pages/Register";
import Contacts from "./pages/Contacts";
import SOS from "./pages/SOS";
import BeMyEyes from "./pages/BeMyEyes";

export default function App() {
const [page, setPage] = useState("mode-select");
  const [mode, setMode] = useState(null); // "text" | "voice"

  function handleChooseMode(chosenMode) {
    setMode(chosenMode);
    setPage("home");
  }

  if (page === "mode-select") {
    return <ModeSelect onChooseMode={handleChooseMode} />;
  }
  if (page === "register") return <Register onNavigate={setPage} />;
  if (page === "contacts") return <Contacts onNavigate={setPage} />;
  if (page === "sos") return <SOS onNavigate={setPage} />;
  if (page === "be-my-eyes") return <BeMyEyes onNavigate={setPage} />;

  return (
    <Home
      onNavigate={setPage}
      initialVoiceOpen={mode === "voice"}
      onResetMode={() => setPage("mode-select")}
    />

import EntryPage from "./pages/EntryPage";
import OnboardingPage from "./pages/OnboardingPage";

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);

  if (!session) {
    return <EntryPage onSelectMode={(choice) => setSession(choice)} />;
  }

  if (!profile) {
    return (
      <OnboardingPage
        session={session}
        onBack={() => setSession(null)}
        onComplete={(completedProfile) => setProfile(completedProfile)}
      />
    );
  }

  return (
    <div style={{ padding: "2rem", color: "#fff", background: "#0b111e", minHeight: "100vh" }}>
      <h2>Welcome, {profile.user.name}</h2>
      <p>
        Mode: <strong>{profile.mode}</strong> | Language: <strong>{profile.language}</strong>
      </p>
      {profile.emergencyContact && (
        <p>
          Emergency Contact: <strong>{profile.emergencyContact.name}</strong> ({profile.emergencyContact.phone})
        </p>
      )}
      <button
        onClick={() => {
          setProfile(null);
          setSession(null);
        }}
      >
        Start Over
      </button>
    </div>

  );
}