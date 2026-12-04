const API_BASE = process.env.REACT_APP_API_URL || "/api/v1";

export async function describeCameraFrame({ imageBase64, language = "en", userId = null }) {
  const res = await fetch(`${API_BASE}/vision/describe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      image_base64: imageBase64,
      language,
      user_id: userId,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || "Could not describe scene");
  }
  return data.description;
}

export async function formatHearingCaption({ transcript, language = "en" }) {
  const res = await fetch(`${API_BASE}/hearing/caption`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript, language }),
  });
  const data = await res.json();
  if (!res.ok) {
    return { caption: transcript, sound_cue: "Speech", urgent: false };
  }
  return data;
}

export async function sendEmergencyAlert({ userId, type = "manual", lat = null, lng = null }) {
  try {
    const res = await fetch(`${API_BASE}/alerts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, type, lat, lng }),
    });
    const data = await res.json();
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: null };
  }
}