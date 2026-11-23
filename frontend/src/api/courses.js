import { request, USE_MOCKS, fakeDelay } from "./client";
import { mockCourses, mockLessons, mockProgress } from "../mocks/data";

export async function getCourses({ category, language } = {}) {
  if (USE_MOCKS) return fakeDelay(mockCourses);
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (language) params.set("language", language);
  const qs = params.toString();
  return request(`/courses${qs ? `?${qs}` : ""}`);
}

export async function getLessons(courseId) {
  if (USE_MOCKS) return fakeDelay(mockLessons.filter((l) => l.course_id === courseId));
  return request(`/courses/${courseId}/lessons`);
}

export async function completeLesson(userId, lessonId) {
  if (USE_MOCKS) return fakeDelay({ user_id: userId, lesson_id: lessonId });
  return request(`/users/${userId}/progress`, {
    method: "POST",
    body: JSON.stringify({ lesson_id: lessonId }),
  });
}

// ASSUMED shape, Member A se confirm karo.
export async function getProgress(userId) {
  if (USE_MOCKS) return fakeDelay(mockProgress);
  return request(`/users/${userId}/progress`);
}