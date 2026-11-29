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
    if (!res.ok) {
      throw new Error(data?.error?.message || "Could not register user");
    }
    return { user: data, savedToBackend: true };
  } catch (err) {
    // Fallback mock user so UI testing isn't blocked if backend/DB isn't up yet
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