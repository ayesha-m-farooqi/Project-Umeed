from flask import Blueprint, jsonify, request
from psycopg2 import errors

from db import get_cursor
from models import DISABILITY_TYPES, error

users_bp = Blueprint("users", __name__)


def check_disabilities(items):
    """Returns an error message, or None if the list is valid."""
    if not isinstance(items, list):
        return "disabilities must be a list"
    for d in items:
        if not isinstance(d, dict) or d.get("type") not in DISABILITY_TYPES:
            return "each disability needs a type: " + ", ".join(DISABILITY_TYPES)
    return None


def load_user(cur, user_id, full=False):
    """Loads a user. With full=True, also loads contacts and hospitals."""
    cur.execute(
        "SELECT id, name, phone, language FROM users WHERE id = %s", (user_id,)
    )
    user = cur.fetchone()
    if not user:
        return None

    cur.execute(
        "SELECT id, type, notes FROM disabilities WHERE user_id = %s ORDER BY id",
        (user_id,),
    )
    user["disabilities"] = cur.fetchall()

    if full:
        cur.execute(
            "SELECT id, name, phone, relation, priority FROM contacts "
            "WHERE user_id = %s ORDER BY priority, id",
            (user_id,),
        )
        user["contacts"] = cur.fetchall()

        cur.execute(
            "SELECT h.id, h.name, h.phone, uh.registered_at "
            "FROM user_hospitals uh JOIN hospitals h ON h.id = uh.hospital_id "
            "WHERE uh.user_id = %s ORDER BY uh.registered_at",
            (user_id,),
        )
        hospitals = cur.fetchall()
        for h in hospitals:
            h["registered_at"] = h["registered_at"].isoformat()
        user["hospitals"] = hospitals

    return user


@users_bp.post("/users")
def create_user():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    phone = (data.get("phone") or "").strip()
    language = (data.get("language") or "en").strip()
    disabilities = data.get("disabilities", [])

    if not name or not phone:
        return jsonify(error("BAD_REQUEST", "name and phone are required")), 400
    problem = check_disabilities(disabilities)
    if problem:
        return jsonify(error("BAD_REQUEST", problem)), 400

    try:
        with get_cursor() as cur:
            cur.execute(
                "INSERT INTO users (name, phone, language) VALUES (%s, %s, %s) RETURNING id",
                (name, phone, language),
            )
            user_id = cur.fetchone()["id"]
            for d in disabilities:
                cur.execute(
                    "INSERT INTO disabilities (user_id, type, notes) VALUES (%s, %s, %s)",
                    (user_id, d["type"], d.get("notes")),
                )
            user = load_user(cur, user_id)
    except errors.UniqueViolation:
        return jsonify(error("CONFLICT", "This phone number is already registered")), 409

    return jsonify(user), 201


@users_bp.get("/users/<int:user_id>")
def get_user(user_id):
    with get_cursor(commit=False) as cur:
        user = load_user(cur, user_id, full=True)
    if not user:
        return jsonify(error("NOT_FOUND", f"User {user_id} does not exist")), 404
    return jsonify(user)


@users_bp.patch("/users/<int:user_id>")
def update_user(user_id):
    data = request.get_json(silent=True) or {}
    fields, values = [], []

    if "name" in data:
        name = (data["name"] or "").strip()
        if not name:
            return jsonify(error("BAD_REQUEST", "name cannot be empty")), 400
        fields.append("name = %s")
        values.append(name)
    if "language" in data:
        language = (data["language"] or "").strip()
        if not language:
            return jsonify(error("BAD_REQUEST", "language cannot be empty")), 400
        fields.append("language = %s")
        values.append(language)
    if "disabilities" in data:
        problem = check_disabilities(data["disabilities"])
        if problem:
            return jsonify(error("BAD_REQUEST", problem)), 400

    if not fields and "disabilities" not in data:
        return jsonify(error("BAD_REQUEST", "Nothing to update")), 400

    with get_cursor() as cur:
        cur.execute("SELECT id FROM users WHERE id = %s", (user_id,))
        if not cur.fetchone():
            return jsonify(error("NOT_FOUND", f"User {user_id} does not exist")), 404

        if fields:
            cur.execute(
                f"UPDATE users SET {', '.join(fields)} WHERE id = %s",
                values + [user_id],
            )
        if "disabilities" in data:
            # PATCH replaces the whole disabilities list
            cur.execute("DELETE FROM disabilities WHERE user_id = %s", (user_id,))
            for d in data["disabilities"]:
                cur.execute(
                    "INSERT INTO disabilities (user_id, type, notes) VALUES (%s, %s, %s)",
                    (user_id, d["type"], d.get("notes")),
                )
        user = load_user(cur, user_id)

    return jsonify(user)
