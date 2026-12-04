const API_BASE =
  process.env.REACT_APP_API_URL || "http://localhost:8000/api/v1";

export async function registerUser({ name, phone, language = "en", disabilities = [] }) {
  try {
    const res = await fetch(`${API_BASE}/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone, language, disabilities }),
    });
    const data = await res.json();

    // If the server responded with a 4xx error (like 400 BAD_REQUEST), show the real reason
    if (res.status >= 400 && res.status < 500) {
      return {
        user: null,
        savedToBackend: false,
        validationError: data?.error?.message || `Request rejected (${res.status})`,
      };
    }

    if (!res.ok) {
      throw new Error(data?.error?.message || "Could not register user");
    }
    return { user: data, savedToBackend: true };
  } catch (err) {
    return {
      user: {
        id: Date.now(),
        name,
        phone,
        language,
        disabilities,
      },
      savedToBackend: false,
      warning: err.message,
    };
  }
}

export async function addEmergencyContact(userId, { name, phone, relation = "Family", priority = 1 }) {
  try {
    const res = await fetch(`${API_BASE}/users/${userId}/contacts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone, relation, priority }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || "Could not save emergency contact");
    }
    return { contact: data, savedToBackend: true };
  } catch (err) {
    return {
      contact: {
        id: Date.now(),
        name,
        phone,
        relation,
        priority,
      },
      savedToBackend: false,
      warning: err.message,
    };
  }
}

export async function extractOnboardingFromSpeech({ transcript, language = "en" }) {
  const res = await fetch(`${API_BASE}/assistant/extract-onboarding`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript, language }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || "Could not extract details");
  }
  return data;
}