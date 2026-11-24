from flask import Blueprint, jsonify, request

from db import get_cursor
from models import error

contacts_bp = Blueprint("contacts", __name__)


def user_exists(cur, user_id):
    cur.execute("SELECT 1 FROM users WHERE id = %s", (user_id,))
    return cur.fetchone() is not None


@contacts_bp.post("/users/<int:user_id>/contacts")
def create_contact(user_id):
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    phone = (data.get("phone") or "").strip()
    relation = (data.get("relation") or "").strip() or None
    priority = data.get("priority", 1)

    if not name or not phone:
        return jsonify(error("BAD_REQUEST", "name and phone are required")), 400
    if not isinstance(priority, int) or isinstance(priority, bool) or priority < 1:
        return jsonify(error("BAD_REQUEST", "priority must be a whole number, 1 or higher")), 400

    with get_cursor() as cur:
        if not user_exists(cur, user_id):
            return jsonify(error("NOT_FOUND", f"User {user_id} does not exist")), 404
        cur.execute(
            "INSERT INTO contacts (user_id, name, phone, relation, priority) "
            "VALUES (%s, %s, %s, %s, %s) "
            "RETURNING id, name, phone, relation, priority",
            (user_id, name, phone, relation, priority),
        )
        contact = cur.fetchone()

    return jsonify(contact), 201


@contacts_bp.get("/users/<int:user_id>/contacts")
def list_contacts(user_id):
    with get_cursor(commit=False) as cur:
        if not user_exists(cur, user_id):
            return jsonify(error("NOT_FOUND", f"User {user_id} does not exist")), 404
        cur.execute(
            "SELECT id, name, phone, relation, priority FROM contacts "
            "WHERE user_id = %s ORDER BY priority, id",
            (user_id,),
        )
        contacts = cur.fetchall()

    return jsonify(contacts)


@contacts_bp.delete("/users/<int:user_id>/contacts/<int:contact_id>")
def delete_contact(user_id, contact_id):
    with get_cursor() as cur:
        cur.execute(
            "DELETE FROM contacts WHERE id = %s AND user_id = %s RETURNING id",
            (contact_id, user_id),
        )
        if not cur.fetchone():
            return jsonify(error("NOT_FOUND", f"Contact {contact_id} not found for user {user_id}")), 404

    return "", 204


@contacts_bp.post("/users/<int:user_id>/contacts/<int:contact_id>/call")
def call_contact(user_id, contact_id):
    with get_cursor(commit=False) as cur:
        cur.execute(
            "SELECT phone FROM contacts WHERE id = %s AND user_id = %s",
            (contact_id, user_id),
        )
        row = cur.fetchone()

    if not row:
        return jsonify(error("NOT_FOUND", f"Contact {contact_id} not found for user {user_id}")), 404

    # MVP: the frontend opens the phone dialler with this link
    return jsonify({"dial": f"tel:{row['phone']}"})