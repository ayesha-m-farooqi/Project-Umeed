function normalize(text) {
  return text.toLowerCase().replace(/[.,!?]/g, "").trim();
}

// Jo bola gaya, usay command mein badalta hai.
export function parseCommand(text) {
  const t = normalize(text);

  if (t.startsWith("call ")) {
    return { type: "call", target: t.slice(5).trim() };
  }
  if (t === "open contacts" || t === "contacts") {
    return { type: "navigate", page: "contacts" };
  }
  if (t === "go home" || t === "open home" || t === "home") {
    return { type: "navigate", page: "home" };
  }
  return { type: "unknown", text: t };
}

// Naam ya relation se contact dhoondta hai ("ammi" ya "mother").
function findContact(contacts, target) {
  const t = target.toLowerCase();
  return (
    contacts.find(
      (c) => c.name.toLowerCase() === t || (c.relation || "").toLowerCase() === t
    ) ||
    contacts.find((c) => {
      const name = c.name.toLowerCase();
      return name.includes(t) || t.includes(name);
    })
  );
}

export default function useVoiceCommand({ contacts = [], onCall, onNavigate, onNotFound, onUnknown }) {
  return function handleTranscript(text) {
    const command = parseCommand(text);

    if (command.type === "call") {
      const contact = findContact(contacts, command.target);
      if (contact) onCall?.(contact);
      else onNotFound?.(command.target);
    } else if (command.type === "navigate") {
      onNavigate?.(command.page);
    } else {
      onUnknown?.(command.text);
    }
  };
}