import { request, USE_MOCKS, fakeDelay } from "./client";
import { mockHospitals, mockUserHospital } from "../mocks/data";

export async function getNearbyHospitals(lat, lng, limit = 3) {
  if (USE_MOCKS) return fakeDelay(mockHospitals);
  return request(`/hospitals/nearby?lat=${lat}&lng=${lng}&limit=${limit}`);
}

export async function registerHospital(userId, hospitalId) {
  if (USE_MOCKS) return fakeDelay(mockUserHospital);
  return request(`/users/${userId}/hospitals`, {
    method: "POST",
    body: JSON.stringify({ hospital_id: hospitalId }),
  });
}