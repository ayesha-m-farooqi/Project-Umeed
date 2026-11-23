import { request, USE_MOCKS, fakeDelay, BASE_URL, authHeaders } from "./client";
import { mockChat, mockDescribe, mockSpeak } from "../mocks/data";

export async function chat(userId, message, speak = true) {
  if (USE_MOCKS) return fakeDelay(mockChat);
  return request("/assistant/chat", {
    method: "POST",
    body: JSON.stringify({ user_id: userId, message, speak }),
  });
}

// Multipart form: user_id, image (jpg/png, max 5 MB), optional question
export async function describeImage(userId, imageFile, question) {
  if (USE_MOCKS) return fakeDelay(mockDescribe);

  const form = new FormData();
  form.append("user_id", userId);
  form.append("image", imageFile);
  if (question) form.append("question", question);

  // Content-Type khud nahi lagana, browser boundary ke saath lagata hai.
  const res = await fetch(`${BASE_URL}/assistant/describe-image`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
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

export async function speak(text, language = "ur") {
  if (USE_MOCKS) return fakeDelay(mockSpeak);
  return request("/assistant/speak", { method: "POST", body: JSON.stringify({ text, language }) });
}