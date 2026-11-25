import { useState } from "react";
import Home from "./pages/Home";
import Register from "./pages/Register";
import Contacts from "./pages/Contacts";
import Assistant from "./pages/Assistant";
import SOS from "./pages/SOS";
import Learn from "./pages/Learn";
import { getUserId } from "./api/client";

const PAGES = {
  home: Home,
  register: Register,
  contacts: Contacts,
  assistant: Assistant,
  sos: SOS,
  learn: Learn,
};

export default function App() {
  const [page, setPage] = useState(getUserId() ? "home" : "register");
  const Page = PAGES[page] || Home;
  return <Page onNavigate={setPage} />;
}