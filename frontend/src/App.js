import { useState } from "react";
import Home from "./pages/Home";
import Register from "./pages/Register";
import Contacts from "./pages/Contacts";
import { getUserId } from "./api/client";

export default function App() {
  const [page, setPage] = useState(getUserId() ? "home" : "register");

  if (page === "register") return <Register onNavigate={setPage} />;
  if (page === "contacts") return <Contacts onNavigate={setPage} />;
  return <Home onNavigate={setPage} />;
}