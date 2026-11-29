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
  );
}