const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";

// Jab tak backend ready na ho, mocks chalte hain. Real API ke liye VITE_USE_MOCKS=false.
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS !== "false";

export function getUserId() {
  return localStorage.getItem("umeed_user_id");
}

export function setUserId(id) {
  localStorage.setItem("umeed_user_id", String(id));
}

export function fakeDelay(data, ms = 300) {
  return new Promise((resolve) => setTimeout(() => resolve(data), ms));
}

export function authHeaders() {
  const id = getUserId();
  return id ? { "X-User-Id": id } : {};
}

export { BASE_URL };

// Har error contract ki shape mein aata hai: { error: { code, message } }
export async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(options.headers || {}),
    },
  });

  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const info = data?.error || { code: "SERVER_ERROR", message: "Something went wrong" };
    const err = new Error(info.message);
    err.code = info.code;
    err.status = res.status;
    throw err;
  }
  return data;
}