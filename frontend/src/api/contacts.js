import { request, USE_MOCKS, fakeDelay } from "./client";
import { mockContacts } from "../mocks/data";

export async function getContacts(userId) {
  if (USE_MOCKS) return fakeDelay(mockContacts);
  return request(`/users/${userId}/contacts`);
}

export async function addContact(userId, contact) {
  if (USE_MOCKS) return fakeDelay({ id: Date.now(), ...contact });
  return request(`/users/${userId}/contacts`, { method: "POST", body: JSON.stringify(contact) });
}

export async function deleteContact(userId, contactId) {
  if (USE_MOCKS) return fakeDelay(null);
  return request(`/users/${userId}/contacts/${contactId}`, { method: "DELETE" });
}

// Returns { dial: "tel:+92..." }. Frontend dialler kholta hai: window.location.href = dial
export async function callContact(userId, contactId) {
  if (USE_MOCKS) {
    const c = mockContacts.find((x) => x.id === contactId) || mockContacts[0];
    return fakeDelay({ dial: `tel:${c.phone}` });
  }
  return request(`/users/${userId}/contacts/${contactId}/call`, { method: "POST" });
}