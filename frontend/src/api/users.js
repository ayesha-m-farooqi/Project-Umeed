import { request, USE_MOCKS, fakeDelay, setUserId } from "./client";
import { mockUser } from "../mocks/data";

export async function registerUser(payload) {
  if (USE_MOCKS) {
    setUserId(mockUser.id);
    return fakeDelay({
      ...mockUser,
      name: payload.name ?? mockUser.name,
      phone: payload.phone ?? mockUser.phone,
      language: payload.language ?? mockUser.language,
    });
  }
  const user = await request("/users", { method: "POST", body: JSON.stringify(payload) });
  setUserId(user.id);
  return user;
}

export async function getUser(id) {
  if (USE_MOCKS) {
    return fakeDelay({ ...mockUser, contacts: [], hospitals: [] });
  }
  return request(`/users/${id}`);
}

export async function updateUser(id, payload) {
  if (USE_MOCKS) return fakeDelay({ ...mockUser, ...payload });
  return request(`/users/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
}