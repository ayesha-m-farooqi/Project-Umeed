"""
Usage:
  python seed.py           add demo data if the tables are empty
  python seed.py --reset   DROP and recreate all tables, then seed (wipes data!)
"""
import sys
from pathlib import Path

from db import get_cursor

SCHEMA = Path(__file__).resolve().parent.parent / "docs" / "schema.sql"

# Demo data only. These are not real hospitals or real phone numbers.
HOSPITALS = [
    ("Demo General Hospital", "+920000000001", 31.5204, 74.3587, "Lahore"),
    ("Demo City Care Hospital", "+920000000002", 31.5497, 74.3436, "Lahore"),
    ("Demo Lakeside Medical Centre", "+920000000003", 31.4697, 74.2728, "Lahore"),
    ("Demo Riverside Hospital", "+920000000004", 31.5820, 74.3294, "Lahore"),
    ("Demo Community Clinic", "+920000000005", 31.5100, 74.3900, "Lahore"),
]

COURSES = [
    ("Basic Computer Skills", "skills", "en", [
        ("What is a computer?", "A computer is a machine that follows instructions to store and process information."),
        ("Using a keyboard", "The keyboard has letters, numbers and special keys. Press a key once to type it."),
    ]),
    ("Everyday English", "language", "en", [
        ("Greetings", "Hello means a friendly hi. Good morning is used before noon."),
        ("Asking for help", "You can say: Can you help me, please? It is polite and clear."),
    ]),
]


def reset_schema():
    with get_cursor() as cur:
        cur.execute(SCHEMA.read_text(encoding="utf-8"))
    print("Schema recreated.")


def seed():
    with get_cursor() as cur:
        cur.execute("SELECT COUNT(*) AS n FROM hospitals")
        if cur.fetchone()["n"] == 0:
            for h in HOSPITALS:
                cur.execute(
                    "INSERT INTO hospitals (name, phone, lat, lng, city) VALUES (%s,%s,%s,%s,%s)", h
                )
            print(f"Inserted {len(HOSPITALS)} hospitals.")
        else:
            print("Hospitals already present, skipped.")

        cur.execute("SELECT COUNT(*) AS n FROM courses")
        if cur.fetchone()["n"] == 0:
            for title, category, language, lessons in COURSES:
                cur.execute(
                    "INSERT INTO courses (title, category, language) VALUES (%s,%s,%s) RETURNING id",
                    (title, category, language),
                )
                course_id = cur.fetchone()["id"]
                for i, (lt, content) in enumerate(lessons, start=1):
                    cur.execute(
                        "INSERT INTO lessons (course_id, title, content, order_no) VALUES (%s,%s,%s,%s)",
                        (course_id, lt, content, i),
                    )
            print(f"Inserted {len(COURSES)} courses with lessons.")
        else:
            print("Courses already present, skipped.")


if __name__ == "__main__":
    if "--reset" in sys.argv:
        reset_schema()
    seed()