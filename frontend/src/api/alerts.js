const BASE = process.env.REACT_APP_API_URL || "http://localhost:8000/api/v1";

async function post(path, userId, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-User-Id": String(userId),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error?.message || `Request failed (${res.status})`);
  }
  return data;
}

export const createAlert = (userId, type, lat, lng) =>
  post("/alerts", userId, { user_id: Number(userId), type, lat, lng });

export const cancelAlert = (userId, alertId) =>
  post(`/alerts/${alertId}/cancel`, userId);

export const confirmAlert = (userId, alertId) =>
  post(`/alerts/${alertId}/confirm`, userId);