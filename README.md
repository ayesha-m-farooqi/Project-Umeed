# Project Umeed

**A voice-first accessibility app for people who cannot use a normal touchscreen.**

Built for **Women Innovate Across Borders** (Pakistan x Sri Lanka), **Track 1: Inclusive South Asian Communities**.

> *Umeed* means "hope" in Urdu.

---

## The problem

People who are blind, deaf, mute or have limited mobility are often left out of the apps everyone else uses. Most apps assume you can see, touch and speak clearly. Emergency help, education and even calling a family member can be out of reach, and this is worse for people who are also poor or live far from services.

## Our idea

One app that combines the things these users need, controlled mainly by voice:

- An AI assistant they can talk to
- Easy contact with the family members they choose
- Registration with nearby hospitals, so help knows who they are
- An alert flow for emergencies, triggered by a distress sound or a manual SOS
- Free, accessible learning

## Features and status

Every feature below is currently **Planned**. We will update this table as features are built and tested.

| Feature | Description | Status |
|---|---|---|
| User registration | Register with name, phone, language and disability type | Planned |
| Voice assistant | Talk to an AI assistant and hear spoken replies | Planned |
| Image description | Photo in, spoken description out, for blind users | Planned |
| Family contacts | Call or message chosen contacts with one tap or voice command | Planned |
| Hospital registration | Register the user with a nearby hospital with their name and disability | Planned |
| Distress-sound SOS | Detect a shriek or loud sound, ask "Are you okay?", then alert contacts and hospital | Planned |
| Manual SOS | One-tap emergency alert | Planned |
| Free education centre | Audio-friendly courses and skills lessons with progress tracking | Planned |
| Multi-language support | Urdu and English first, with Sinhala and Tamil in mind | Planned |
| Earning tools | Ways for users to earn small amounts of money | Planned |

## How the emergency flow is designed to work

We deliberately do not call an ambulance the moment a loud sound is heard, because loud sounds are common and false alarms are costly.

1. The app detects a distress sound or the user taps SOS. An alert is created with status `pending`.
2. The app speaks and vibrates: "Are you okay?" for 10 seconds.
3. If the user responds, the alert is `cancelled`.
4. If there is no response, the alert is `confirmed`. The user's contacts and registered hospital are notified.

In the hackathon build, notification will be a logged record and an on-screen demo alert. Real SMS and emergency calling are future work.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React (voice-first, high-contrast, screen-reader friendly) |
| Backend | Flask (REST API) |
| Database | PostgreSQL |
| AI | Gemini API (chat and image description) |
| Voice | Text-to-speech and speech input |

*This section will be updated if the stack changes.*

## Architecture

```
React frontend  <-->  Flask REST API  <-->  PostgreSQL
                          |
                          +--> AI service (chat, image description, TTS)
                          +--> Alerts service (SOS flow)
```

The full endpoint list, request and response examples, and error format are in **[API Contract](docs/API.md)**.

## Data model

```
users, disabilities, contacts, hospitals, user_hospitals,
alerts, assistant_logs, courses, lessons, progress
```

Full schema is in `docs/schema.sql` once added.

## Getting started

```bash
# clone the repository
git clone <repo-url>
cd project-umeed

# backend
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # add your own keys
flask run --port 8000

# frontend (in a second terminal)
cd frontend
npm install
npm start
```

Create a `.env` file with:

```
GEMINI_API_KEY=your_key_here
DATABASE_URL=postgresql://user:password@localhost:5432/umeed
```

Never commit `.env` or API keys.

## Repository structure

```
project-umeed/
  backend/      Flask API, models, services
  frontend/     React app
  docs/         API contract, schema, design notes
  README.md
```

## Team

| Name | Role |
|---|---|
| Ayesha | Backend (database, APIs, alerts, deployment) |
| _Member 2_ | AI and voice (assistant, image description, text-to-speech, sound detection) |
| _Member 3_ | Frontend and education (voice-first UI, learning centre, demo) |

## Roadmap

- **Now (hackathon):** registration, contacts, assistant, hospital registration with demo data, SOS flow
- **Next:** real SMS and emergency-service integration, partnerships with hospitals, offline support
- **Later:** earning tools, more South Asian languages, community and caregiver features

## Limitations

- Hospitals are demo data. Real hospital partnerships are not yet in place.
- Sound detection can produce false alarms, which is why the confirmation countdown exists.
- The app is not a replacement for professional emergency services.

## Acknowledgements

Built for the Women Innovate Across Borders hackathon. Thanks to the organizers and mentors.

## License

To be decided by the team.
