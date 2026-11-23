-- Project Umeed schema. Source of truth for the database.

DROP TABLE IF EXISTS progress, lessons, courses, assistant_logs, alerts,
  user_hospitals, hospitals, contacts, disabilities, users CASCADE;

CREATE TABLE users (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL UNIQUE,
  language    TEXT NOT NULL DEFAULT 'en',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE disabilities (
  id       SERIAL PRIMARY KEY,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type     TEXT NOT NULL CHECK (type IN ('visual','hearing','speech','mobility','other')),
  notes    TEXT
);

CREATE TABLE contacts (
  id        SERIAL PRIMARY KEY,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  phone     TEXT NOT NULL,
  relation  TEXT,
  priority  INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE hospitals (
  id     SERIAL PRIMARY KEY,
  name   TEXT NOT NULL,
  phone  TEXT NOT NULL,
  lat    DOUBLE PRECISION NOT NULL,
  lng    DOUBLE PRECISION NOT NULL,
  city   TEXT
);

CREATE TABLE user_hospitals (
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hospital_id    INTEGER NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  registered_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, hospital_id)
);

CREATE TABLE alerts (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('sound','manual')),
  lat         DOUBLE PRECISION,
  lng         DOUBLE PRECISION,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending','confirmed','cancelled')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE assistant_logs (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode        TEXT NOT NULL CHECK (mode IN ('chat','image','tts')),
  input       TEXT,
  output      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE courses (
  id        SERIAL PRIMARY KEY,
  title     TEXT NOT NULL,
  category  TEXT NOT NULL,
  language  TEXT NOT NULL DEFAULT 'en',
  is_free   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE lessons (
  id         SERIAL PRIMARY KEY,
  course_id  INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  audio_url  TEXT,
  order_no   INTEGER NOT NULL
);

CREATE TABLE progress (
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id     INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  completed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, lesson_id)
);

CREATE INDEX idx_contacts_user ON contacts(user_id, priority);
CREATE INDEX idx_alerts_user ON alerts(user_id, created_at DESC);
CREATE INDEX idx_lessons_course ON lessons(course_id, order_no);