import { useEffect, useState } from "react";
import BigButton from "../components/BigButton";
import Captions from "../components/Captions";
import { getCourses, getLessons, completeLesson, getProgress } from "../api/courses";
import { getUserId } from "../api/client";
import useSpeech from "../hooks/useSpeech";

export default function Learn({ onNavigate }) {
  const userId = getUserId();
  const { speak, play } = useSpeech();
  const [courses, setCourses] = useState([]);
  const [course, setCourse] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [done, setDone] = useState([]); // completed lesson ids
  const [caption, setCaption] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function init() {
      try {
        const data = await getCourses({});
        setCourses(data.courses);
      } catch (err) {
        setError(err.message);
      }
      if (userId) {
        try {
          // ASSUMED shape: { completed_lessons: [ids] }. Member A se confirm karo.
          const p = await getProgress(userId);
          setDone(p?.completed_lessons ?? []);
        } catch {
          /* progress shape confirm hone tak khali rehne do */
        }
      }
    }
    init();
  }, [userId]);

  async function openCourse(c) {
    setCourse(c);
    setLessons([]);
    setCaption("");
    try {
      const data = await getLessons(c.id);
      const list = Array.isArray(data) ? data : data.lessons ?? [];
      setLessons([...list].sort((a, b) => a.order_no - b.order_no));
    } catch (err) {
      setError(err.message);
    }
  }

  function listen(lesson) {
    setCaption(lesson.content);
    play(lesson.audio_url, lesson.content);
  }

  async function markDone(lesson) {
    try {
      await completeLesson(Number(userId), lesson.id);
      setDone((prev) => (prev.includes(lesson.id) ? prev : [...prev, lesson.id]));
      speak("Lesson completed. Well done.");
    } catch (err) {
      setCaption(`Could not save progress: ${err.message}`);
    }
  }

  if (!course) {
    return (
      <main className="app">
        <h1>Learn</h1>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        {courses.length === 0 && !error && <p>Loading courses...</p>}
        {courses.map((c) => (
          <BigButton
            key={c.id}
            label={c.title}
            icon="📚"
            onClick={() => openCourse(c)}
            ariaLabel={`Open course ${c.title}`}
          />
        ))}
        <BigButton label="Home" variant="secondary" onClick={() => onNavigate("home")} />
      </main>
    );
  }

  const completedHere = lessons.filter((l) => done.includes(l.id)).length;
  const pct = lessons.length ? Math.round((completedHere / lessons.length) * 100) : 0;

  return (
    <main className="app">
      <h1>{course.title}</h1>
      <div
        className="progress"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Course progress"
      >
        <div className="progress__fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="hint">{pct}% complete</p>

      <Captions text={caption} label="Lesson text" />

      {lessons.map((l) => {
        const isDone = done.includes(l.id);
        return (
          <section
            key={l.id}
            className={`lesson-card ${isDone ? "lesson-card--done" : ""}`}
            aria-label={`Lesson ${l.order_no}: ${l.title}`}
          >
            <strong>
              {l.order_no}. {l.title} {isDone ? "(done)" : ""}
            </strong>
            <BigButton label="Listen" icon="🔊" onClick={() => listen(l)} />
            {!isDone && (
              <BigButton
                label="Mark complete"
                icon="✅"
                variant="secondary"
                onClick={() => markDone(l)}
                disabled={!userId}
              />
            )}
          </section>
        );
      })}

      {!userId && <p className="hint">Register to save your progress.</p>}

      <BigButton label="Back to courses" variant="secondary" onClick={() => setCourse(null)} />
      <BigButton label="Home" variant="secondary" onClick={() => onNavigate("home")} />
    </main>
  );
}