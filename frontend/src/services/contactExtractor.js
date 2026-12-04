const EMERGENCY_KEYWORDS = [
  { pattern: /\b(ami|ammi|amma|mom|mother|mama)\b/i, relation: "Mother", priority: 1 },
  { pattern: /\b(abu|abbu|abba|dad|father|baba|papa)\b/i, relation: "Father", priority: 2 },
  { pattern: /\b(bhai|brother|bhaiya)\b/i, relation: "Brother", priority: 3 },
  { pattern: /\b(baji|api|sister|behen)\b/i, relation: "Sister", priority: 4 },
  { pattern: /\b(husband|wife|spouse)\b/i, relation: "Spouse", priority: 5 },
  { pattern: /\b(doctor|dr\.?|hospital|clinic|ambulance)\b/i, relation: "Doctor / Medical", priority: 6 },
];

export function classifyEmergencyContacts(rawContacts = []) {
  const matched = [];
  for (const c of rawContacts) {
    const name = (c.name || "").trim();
    const phone = (c.phone || "").trim();
    if (!name || !phone) continue;
    const hit = EMERGENCY_KEYWORDS.find((k) => k.pattern.test(name));
    if (hit) {
      matched.push({
        name,
        phone,
        relation: hit.relation,
        priority: hit.priority,
        isEmergency: true,
        badge: "EMERGENCY",
      });
    }
  }
  return matched.sort((a, b) => a.priority - b.priority);
}

// 1. Mobile Android Chrome Contact Picker API (requires HTTPS)
export async function pickContactsFromDevice() {
  const supported = "contacts" in navigator && "ContactsManager" in window;
  if (!supported) {
    throw new Error("CONTACT_PICKER_UNSUPPORTED");
  }

  const picked = await navigator.contacts.select(["name", "tel"], {
    multiple: true,
  });

  const normalized = picked.map((item) => ({
    name: Array.isArray(item.name) ? item.name[0] : item.name || "",
    phone: Array.isArray(item.tel) ? item.tel[0] : item.tel || "",
  }));

  const smartMatches = classifyEmergencyContacts(normalized);
  // If user explicitly picked contacts that didn't match keywords, still include them!
  const fallbackSelected = normalized
    .filter((n) => n.name && n.phone && !smartMatches.some((m) => m.phone === n.phone))
    .map((n, idx) => ({
      name: n.name,
      phone: n.phone,
      relation: "Emergency Contact",
      priority: 10 + idx,
    }));

  return [...smartMatches, ...fallbackSelected];
}

// 2. Fallback .vcf (vCard) parser for iPhone / Laptop testing
export function parseVCardText(vcfText) {
  const cards = vcfText.split(/BEGIN:VCARD/i).slice(1);
  const parsed = [];

  for (const card of cards) {
    const fnMatch = card.match(/^FN[^:]*:(.+)$/im);
    const telMatch = card.match(/^TEL[^:]*:(.+)$/im);
    if (fnMatch && telMatch) {
      parsed.push({
        name: fnMatch[1].trim(),
        phone: telMatch[1].trim(),
      });
    }
  }

  return classifyEmergencyContacts(parsed);
}