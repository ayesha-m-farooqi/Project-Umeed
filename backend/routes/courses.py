from flask import Blueprint, jsonify, request

from db import get_cursor
from models import error

courses_bp = Blueprint("courses", __name__)


@courses_bp.get("/courses")
def list_courses():
    category = request.args.get("category")
    language = request.args.get("language")

    sql = "SELECT id, title, category, language, is_free FROM courses"
    conditions, params = [], []
    if category:
        conditions.append("category = %s")
        params.append(category)
    if language:
        conditions.append("language = %s")
        params.append(language)
    if conditions:
        sql += " WHERE " + " AND ".join(conditions)
    sql += " ORDER BY id"

    with get_cursor(commit=False) as cur:
        cur.execute(sql, params)
        courses = cur.fetchall()

    return jsonify({"courses": courses})


@courses_bp.get("/courses/<int:course_id>/lessons")
def list_lessons(course_id):
    with get_cursor(commit=False) as cur:
        cur.execute("SELECT 1 FROM courses WHERE id = %s", (course_id,))
        if not cur.fetchone():
            return jsonify(error("NOT_FOUND", f"Course {course_id} does not exist")), 404
        cur.execute(
            "SELECT id, title, content, audio_url, order_no FROM lessons "
            "WHERE course_id = %s ORDER BY order_no, id",
            (course_id,),
        )
        lessons = cur.fetchall()

    return jsonify({"lessons": lessons})


@courses_bp.post("/users/<int:user_id>/progress")
def complete_lesson(user_id):
    data = request.get_json(silent=True) or {}
    lesson_id = data.get("lesson_id")

    if not isinstance(lesson_id, int) or isinstance(lesson_id, bool):
        return jsonify(error("BAD_REQUEST", "lesson_id is required and must be a whole number")), 400

    with get_cursor() as cur:
        cur.execute("SELECT 1 FROM users WHERE id = %s", (user_id,))
        if not cur.fetchone():
            return jsonify(error("NOT_FOUND", f"User {user_id} does not exist")), 404
        cur.execute("SELECT 1 FROM lessons WHERE id = %s", (lesson_id,))
        if not cur.fetchone():
            return jsonify(error("NOT_FOUND", f"Lesson {lesson_id} does not exist")), 404

        cur.execute(
            "INSERT INTO progress (user_id, lesson_id) VALUES (%s, %s) "
            "ON CONFLICT DO NOTHING RETURNING user_id, lesson_id, completed_at",
            (user_id, lesson_id),
        )
        row = cur.fetchone()
        status = 201
        if not row:
            # Already completed earlier: return the existing record, not an error
            cur.execute(
                "SELECT user_id, lesson_id, completed_at FROM progress "
                "WHERE user_id = %s AND lesson_id = %s",
                (user_id, lesson_id),
            )
            row = cur.fetchone()
            status = 200

    row["completed_at"] = row["completed_at"].isoformat()
    return jsonify(row), status


@courses_bp.get("/users/<int:user_id>/progress")
def get_progress(user_id):
    with get_cursor(commit=False) as cur:
        cur.execute("SELECT 1 FROM users WHERE id = %s", (user_id,))
        if not cur.fetchone():
            return jsonify(error("NOT_FOUND", f"User {user_id} does not exist")), 404

        cur.execute(
            "SELECT p.lesson_id, l.course_id, p.completed_at "
            "FROM progress p JOIN lessons l ON l.id = p.lesson_id "
            "WHERE p.user_id = %s ORDER BY p.completed_at",
            (user_id,),
        )
        completed = cur.fetchall()

        cur.execute(
            "SELECT c.id AS course_id, c.title, "
            "       COUNT(l.id) AS total, COUNT(p.lesson_id) AS completed "
            "FROM courses c "
            "LEFT JOIN lessons l ON l.course_id = c.id "
            "LEFT JOIN progress p ON p.lesson_id = l.id AND p.user_id = %s "
            "GROUP BY c.id, c.title ORDER BY c.id",
            (user_id,),
        )
        courses = cur.fetchall()

    for c in completed:
        c["completed_at"] = c["completed_at"].isoformat()
    for c in courses:
        c["percent"] = round(c["completed"] * 100 / c["total"]) if c["total"] else 0

    return jsonify({"completed_lessons": completed, "courses": courses})