import { request, USE_MOCKS, fakeDelay } from "./client";
import { mockAlertCreated, mockAlertCancelled, mockAlertConfirmed } from "../mocks/data";

// type: "sound" ya "manual"
export async function createAlert({ user_id, type, lat, lng }) {
  if (USE_MOCKS) return fakeDelay(mockAlertCreated);
  return request("/alerts", { method: "POST", body: JSON.stringify({ user_id, type, lat, lng }) });
}

export async function cancelAlert(alertId) {
  if (USE_MOCKS) return fakeDelay(mockAlertCancelled);
  return request(`/alerts/${alertId}/cancel`, { method: "POST" });
}

export async function confirmAlert(alertId) {
  if (USE_MOCKS) return fakeDelay(mockAlertConfirmed);
  return request(`/alerts/${alertId}/confirm`, { method: "POST" });
}

// ASSUMED shape: contract mein response ka exact format nahi hai. Member A se confirm karo.
export async function getAlerts(userId) {
  if (USE_MOCKS) return fakeDelay([]);
  return request(`/users/${userId}/alerts`);
}