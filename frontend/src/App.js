import { useState } from "react";
import EntryPageTryTest from "./pages/EntryPageTryTest";
import OnboardingPage from "./pages/OnboardingPage";
import AccessibilityHub from "./pages/AccessibilityHub";

export default function App() {
  const [profile, setProfile] = useState(null);
  const [showRegister, setShowRegister] = useState(false);

  if (!profile) {
    return (
      <EntryPageTryTest
        onComplete={(detectedProfile) => {
          setProfile(detectedProfile);
          setShowRegister(false);
        }}
      />
    );
  }

  if (showRegister) {
    return (
      <OnboardingPage
        session={{ mode: profile.mode, language: profile.language }}
        onBack={() => setShowRegister(false)}
        onComplete={(savedProfile) => {
          setProfile(savedProfile);
          setShowRegister(false);
        }}
      />
    );
  }

  return (
    <AccessibilityHub
      profile={profile}
      onOpenRegister={() => setShowRegister(true)}
      onReset={() => {
        setProfile(null);
        setShowRegister(false);
      }}
    />
  );
}