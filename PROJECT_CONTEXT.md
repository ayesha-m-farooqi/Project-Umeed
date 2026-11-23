# PROJECT CONTEXT FOR AI ASSISTANTS

> **How to use this file:** Paste the whole file into your AI assistant (ChatGPT, Claude, Gemini, Copilot, etc.) at the start of a conversation, then add one line saying which member you are, for example: *"I am Member B (AI and voice). Start with my Day 1 tasks."*
> Keep this file in the repo at `docs/PROJECT_CONTEXT.md` so everyone uses the same version.

---

## 0. Instructions for the AI reading this

You are helping one member of a three-person university hackathon team. Read this whole file before answering.

1. Ask the user which member they are (A, B or C) if they have not said. Work only on that member's area unless asked otherwise.
2. **Follow the API contract in section 6 exactly.** Do not rename fields, routes, enum values or the error format. If you think the contract should change, say so to the user and let them raise it with the team. Do not change it silently.
3. Use the tech stack in section 4. Do not switch frameworks or add large dependencies without asking.
4. Never put API keys or secrets in code. They go in `.env`, which is never committed.
5. Prefer small, working steps. Give runnable code and say how to test it.
6. Accessibility is the whole point of this project. Every user-facing choice should work for someone who cannot see, hear, speak, or touch a screen easily.
7. Do not claim a feature works unless it has been run. The team's README marks features "Planned" until they are demonstrated.
8. If something here is unclear or missing, ask the user instead of guessing.

---

## 1. The project in brief

**Name:** Project Umeed ("umeed" means "hope" in Urdu)

**One line:** A voice-first accessibility app for people who cannot use a normal touchscreen, combining an AI assistant, easy family contact, hospital registration, an emergency alert flow, and free accessible education.

**Event:** Women Innovate Across Borders, a virtual hackathon for university women in Pakistan and Sri Lanka.
- Build phase: 23 November to 3 December 2026
- Track: **Track 1: Inclusive South Asian Communities**
- Team: 3 members

**Who it is for:** People who are blind, deaf, mute or have limited mobility, especially those who are also poor or far from services.

**Why it is different:** Existing apps do pieces of this (Be My Eyes, Seeing AI, Live Transcribe, phone SOS). We combine them into one voice-first app with local emergency handling and accessible learning, designed for South Asian languages.

---

## 2. Core features

| # | Feature | Notes |
|---|---|---|
| 1 | User registration | Name, phone, language, disability type |
| 2 | Voice assistant | Chat with an AI and hear spoken replies |
| 3 | Image description | Photo in, spoken description out, for blind users |
| 4 | Family contacts | Call or message chosen contacts with one tap or voice command |
| 5 | Hospital registration | Register a user with a nearby hospital with their name and disability |
| 6 | Distress-sound SOS | Detect a shriek or loud sound, confirm with the user, then alert contacts and hospital |
| 7 | Manual SOS | One-tap emergency alert |
| 8 | Free education centre | Audio-friendly courses and skills lessons with progress tracking |
| 9 | Multi-language | Urdu and English first, Sinhala and Tamil later |
| 10 | Earning tools | Future idea, not in the build |

**Status rule:** In the README every feature is marked **Planned** until it runs in the demo. Then it becomes **MVP**.

### Emergency flow (important design decision)

We do NOT call an ambulance the instant a loud sound is detected, because false alarms are common.

1. App detects a distress sound or the user taps SOS. `POST /alerts` creates an alert with status `pending`.
2. App speaks and vibrates "Are you okay?" for 10 seconds.
3. If the user responds, `POST /alerts/{id}/cancel` sets status `cancelled`.
4. If there is no response, `POST /alerts/{id}/confirm` sets status `confirmed`, and the backend notifies the user's contacts and registered hospital.

For the hackathon, "notify" means a logged record plus a visible demo alert. Real SMS and emergency-service calls are future work. Hospitals are seeded demo data.

---

## 3. Team roles

| Member | Role | Owns |
|---|---|---|
| **A** | Backend | Database, schema, users, contacts, hospitals, alerts API, deployment |
| **B** | AI and voice | Assistant chat, image description, text-to-speech, sound detection |
| **C** | Frontend and education | Voice-first UI, learning centre, README, demo video |

Names: A = `<name>`, B = `<name>`, C = `<name>`

---

## 4. Tech stack

| Layer | Choice |
|---|---|
| Frontend | React, voice-first, high contrast, screen-reader friendly |
| Backend | Flask (Python), REST API |
| Database | PostgreSQL |
| AI | Gemini API for chat and image description |
| Voice | Text-to-speech and browser speech input |

Local backend URL: `http://localhost:8000/api/v1`

Environment variables (`.env`, never committed):
```
GEMINI_API_KEY=your_key_here
DATABASE_URL=postgresql://user:password@localhost:5432/umeed
```

---

## 5. Repository structure

```
project-umeed/
├── README.md
├── .gitignore                 (must include .env, venv/, node_modules/)
├── .env.example
├── backend/
│   ├── app.py                 Flask entry point
│   ├── config.py
│   ├── requirements.txt
│   ├── db.py
│   ├── models.py
│   ├── seed.py                demo hospitals and sample courses
│   ├── routes/
│   │   ├── users.py
│   │   ├── contacts.py
│   │   ├── hospitals.py
│   │   ├── alerts.py
│   │   ├── assistant.py
│   │   └── courses.py
│   ├── services/
│   │   ├── ai.py
│   │   ├── tts.py
│   │   ├── sound_detect.py
│   │   └── notify.py
│   └── tests/
├── frontend/
│   ├── package.json
│   ├── public/
│   └── src/
│       ├── App.jsx
│       ├── api/               one file per backend area
│       ├── mocks/             mock JSON copied from section 6
│       ├── components/        BigButton, VoiceButton, Captions, AlertBanner
│       ├── pages/             Register, Home, Contacts, Assistant, SOS, Learn
│       ├── hooks/             useSpeech, useVoiceCommand
│       └── styles/
├── docs/
│   ├── API.md
│   ├── PROJECT_CONTEXT.md     (this file)
│   ├── schema.sql
│   └── screenshots/
└── demo/                      demo video link, test audio, test images
```

**Git rules:**
- `main` always works. Nobody pushes directly to it.
- Branch names: `backend/alerts-api`, `frontend/register-page`, `ai/describe-image`.
- Open a pull request and get one teammate to look before merging.
- Work inside your own folder where possible to avoid merge conflicts.
- Pull `main` before starting and push your branch before stopping.

---

## 6. API CONTRACT (source of truth)

### Conventions
- JSON in and out, `Content-Type: application/json`
- IDs are integers. Timestamps are ISO 8601 UTC, like `2026-11-22T10:30:00Z`
- Auth for the MVP: every request sends header `X-User-Id: <id>` after registration. Real auth is Planned.
- Every error uses this shape:

```json
{ "error": { "code": "NOT_FOUND", "message": "User 12 does not exist" } }
```
Codes: `BAD_REQUEST` (400), `NOT_FOUND` (404), `CONFLICT` (409), `SERVER_ERROR` (500).

### Database tables
```
users(id, name, phone, language, created_at)
disabilities(id, user_id, type, notes)
contacts(id, user_id, name, phone, relation, priority)
hospitals(id, name, phone, lat, lng, city)
user_hospitals(user_id, hospital_id, registered_at)
alerts(id, user_id, type, lat, lng, status, created_at)
assistant_logs(id, user_id, mode, input, output, created_at)
courses(id, title, category, language, is_free)
lessons(id, course_id, title, content, audio_url, order_no)
progress(user_id, lesson_id, completed_at)
```
Enums:
- `disabilities.type`: `visual | hearing | speech | mobility | other`
- `alerts.type`: `sound | manual`
- `alerts.status`: `pending | confirmed | cancelled`
- `assistant_logs.mode`: `chat | image | tts`

### Users (Member A)

**POST /users**
```json
{
  "name": "Sara",
  "phone": "+923001234567",
  "language": "ur",
  "disabilities": [{ "type": "visual", "notes": "fully blind" }]
}
```
Response `201`:
```json
{ "id": 1, "name": "Sara", "phone": "+923001234567", "language": "ur",
  "disabilities": [{ "id": 1, "type": "visual", "notes": "fully blind" }] }
```
Errors: `409 CONFLICT` if the phone is already registered.

**GET /users/{id}** returns the same object plus `contacts` and `hospitals`.
**PATCH /users/{id}** updates `name`, `language` or `disabilities`, returns the updated user.

### Contacts (Member A)

**POST /users/{id}/contacts**
```json
{ "name": "Ammi", "phone": "+923009876543", "relation": "mother", "priority": 1 }
```
Response `201`: the contact with its `id`.

**GET /users/{id}/contacts** returns a list ordered by `priority` (1 is called first).
**DELETE /users/{id}/contacts/{contact_id}** returns `204`.
**POST /users/{id}/contacts/{contact_id}/call** returns `{ "dial": "tel:+923009876543" }` (MVP: the frontend opens the dialler).

### Hospitals (Member A). Seeded demo data for the MVP.

**GET /hospitals/nearby?lat=31.52&lng=74.35&limit=3**
```json
{ "hospitals": [{ "id": 2, "name": "Demo General Hospital", "phone": "+92421234567", "distance_km": 1.8 }] }
```

**POST /users/{id}/hospitals**
```json
{ "hospital_id": 2 }
```
Response `201`: `{ "user_id": 1, "hospital_id": 2, "registered_at": "..." }`

### Alerts and SOS (A for the API, B for sound detection)

**POST /alerts**
```json
{ "user_id": 1, "type": "sound", "lat": 31.52, "lng": 74.35 }
```
Response `201`: `{ "id": 7, "status": "pending", "countdown_seconds": 10 }`

**POST /alerts/{id}/cancel** returns `{ "id": 7, "status": "cancelled" }`

**POST /alerts/{id}/confirm** returns
```json
{ "id": 7, "status": "confirmed",
  "notified": { "contacts": ["Ammi"], "hospital": "Demo General Hospital" } }
```

**GET /users/{id}/alerts** returns alert history, newest first.

### Assistant (Member B)

All assistant routes return `text` and, when asked, a spoken `audio_url`. Every call is logged to `assistant_logs`.

**POST /assistant/chat**
```json
{ "user_id": 1, "message": "What time is it?", "speak": true }
```
Response:
```json
{ "text": "It is 3:30 PM.", "audio_url": "/media/tts/abc123.mp3" }
```

**POST /assistant/describe-image**: multipart form with `user_id`, `image` (jpg or png, max 5 MB) and optional `question`.
```json
{ "text": "A street with a red car on the left and a person crossing.", "audio_url": "/media/tts/def456.mp3" }
```

**POST /assistant/speak**
```json
{ "text": "Hello Sara", "language": "ur" }
```
Response: `{ "audio_url": "/media/tts/ghi789.mp3" }`

**POST /assistant/transcribe** (Planned, nice to have): multipart form with `audio`. Response: `{ "text": "..." }`

### Education (C for the UI, A for the API)

**GET /courses?category=skills&language=ur**
```json
{ "courses": [{ "id": 1, "title": "Basic Computer Skills", "category": "skills", "language": "ur", "is_free": true }] }
```
**GET /courses/{id}/lessons** returns lessons ordered by `order_no`, each with `content` and `audio_url`.
**POST /users/{id}/progress** with `{ "lesson_id": 4 }`, returns `201`.
**GET /users/{id}/progress** returns completed lessons and a per-course completion percentage.

---

## 7. First tasks by member

### Member A: Backend
**Day 1**
- Create the repo and folder structure, `.gitignore`, `.env.example` and a Flask app with `/health`. Done when both teammates can clone and run it.
- Write `schema.sql` and `models.py` with all 10 tables.
- Write `seed.py` with 5 demo hospitals and 2 sample courses.
- Copy the contract into `docs/API.md`.

**Day 2**
- Build `POST /users` and `GET /users/{id}` (with the 409 on duplicate phone).
- Build the contacts endpoints (create, list by priority, delete, call).
- Build `GET /hospitals/nearby` and `POST /users/{id}/hospitals`.

### Member B: AI and voice
**Day 1**
- Test the Gemini key with one successful text call from a small script.
- Test image description with one image.
- Pick and test text-to-speech that supports Urdu and English (one playable file each).
- Write a system prompt for the assistant: short, clear, calm answers, because users may be listening.

**Day 2**
- Build `services/ai.py` and `POST /assistant/chat`, logging to `assistant_logs`.
- Build `POST /assistant/describe-image` (multipart, 5 MB limit).
- Collect test audio (a scream, normal speech, TV noise) into `demo/` for sound detection.

### Member C: Frontend and education
**Day 1**
- Create the React app in `frontend/` with the folder layout above.
- Design the voice-first flow (one main action per screen, huge buttons, high contrast): Register, Home, Contacts, Assistant, SOS.
- Set up `mocks/` and `api/` using the example JSON from section 6.
- Build shared components: `BigButton`, `VoiceButton`, `Captions`.

**Day 2**
- Build the Register page using mock data.
- Build the Contacts page with large call buttons.
- Add voice commands with the browser speech APIs, such as "call Ammi". Done when one command works end to end.

---

## 8. Rules for the whole team

- Never rename a field or route without announcing it in the Discord `#backend` channel first.
- The frontend builds against mock JSON until the real endpoint is ready.
- Every endpoint returns the error shape from section 6.
- Secrets live in `.env` only.
- Post in the Discord `#standup` channel daily: done, doing, blocked.
- Stuck for more than 30 minutes? Post in `#blockers` with what you tried and the error message.

## 9. Limitations to remember

- Hospitals are demo data. Real partnerships are not in place.
- Sound detection can give false alarms, which is why the confirmation countdown exists.
- The app does not replace professional emergency services.

---


