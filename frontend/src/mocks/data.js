// Sab data API contract (docs/PROJECT_CONTEXT.md section 6) se liya gaya hai.

export const mockUser = {
  id: 1,
  name: "Sara",
  phone: "+923001234567",
  language: "ur",
  disabilities: [{ id: 1, type: "visual", notes: "fully blind" }],
};

export const mockContacts = [
  { id: 1, name: "Ammi", phone: "+923009876543", relation: "mother", priority: 1 },
  { id: 2, name: "Abbu", phone: "+923001112233", relation: "father", priority: 2 },
];

export const mockHospitals = {
  hospitals: [
    { id: 2, name: "Demo General Hospital", phone: "+92421234567", distance_km: 1.8 },
  ],
};

export const mockUserHospital = {
  user_id: 1,
  hospital_id: 2,
  registered_at: "2026-11-23T10:30:00Z",
};

export const mockAlertCreated = { id: 7, status: "pending", countdown_seconds: 10 };
export const mockAlertCancelled = { id: 7, status: "cancelled" };
export const mockAlertConfirmed = {
  id: 7,
  status: "confirmed",
  notified: { contacts: ["Ammi"], hospital: "Demo General Hospital" },
};

export const mockChat = { text: "It is 3:30 PM.", audio_url: "/media/tts/abc123.mp3" };
export const mockDescribe = {
  text: "A street with a red car on the left and a person crossing.",
  audio_url: "/media/tts/def456.mp3",
};
export const mockSpeak = { audio_url: "/media/tts/ghi789.mp3" };

export const mockCourses = {
  courses: [
    { id: 1, title: "Basic Computer Skills", category: "skills", language: "ur", is_free: true },
  ],
};

// Contract mein lessons ke fields poore nahi likhe. Yeh table columns se liya hai.
export const mockLessons = [
  { id: 1, course_id: 1, title: "Computer on karna", content: "Power button dabayein.", audio_url: "/media/lessons/1.mp3", order_no: 1 },
  { id: 2, course_id: 1, title: "Keyboard ka istemal", content: "Keys ko pehchanein.", audio_url: "/media/lessons/2.mp3", order_no: 2 },
];

// ASSUMED: contract mein progress ka exact shape nahi hai. Member A se confirm karo.
export const mockProgress = {
  completed_lessons: [1],
  courses: [{ course_id: 1, completion_percent: 50 }],
};