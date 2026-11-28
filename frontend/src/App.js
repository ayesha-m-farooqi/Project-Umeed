import { useState } from "react";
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