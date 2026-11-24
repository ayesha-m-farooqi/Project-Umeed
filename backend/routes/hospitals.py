import math

from flask import Blueprint, jsonify, request
from psycopg2 import errors

from db import get_cursor
from models import error

hospitals_bp = Blueprint("hospitals", __name__)


def distance_km(lat1, lng1, lat2, lng2):
    """Straight-line distance between two coordinates (haversine formula)."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


@hospitals_bp.get("/hospitals/nearby")
def nearby_hospitals():
    try:
        lat = float(request.args["lat"])
        lng = float(request.args["lng"])
    except (KeyError, ValueError):
        return jsonify(error("BAD_REQUEST", "lat and lng are required and must be numbers")), 400
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        return jsonify(error("BAD_REQUEST", "lat must be -90 to 90 and lng must be -180 to 180")), 400

    try:
        limit = int(request.args.get("limit", 3))
    except ValueError:
        return jsonify(error("BAD_REQUEST", "limit must be a whole number")), 400
    limit = max(1, min(limit, 20))

    with get_cursor(commit=False) as cur:
        cur.execute("SELECT id, name, phone, lat, lng FROM hospitals")
        rows = cur.fetchall()

    results = [
        {
            "id": h["id"],
            "name": h["name"],
            "phone": h["phone"],
            "distance_km": round(distance_km(lat, lng, h["lat"], h["lng"]), 1),
        }
        for h in rows
    ]
    results.sort(key=lambda h: h["distance_km"])

    return jsonify({"hospitals": results[:limit]})


@hospitals_bp.post("/users/<int:user_id>/hospitals")
def register_hospital(user_id):
    data = request.get_json(silent=True) or {}
    hospital_id = data.get("hospital_id")

    if not isinstance(hospital_id, int) or isinstance(hospital_id, bool):
        return jsonify(error("BAD_REQUEST", "hospital_id is required and must be a whole number")), 400

    try:
        with get_cursor() as cur:
            cur.execute("SELECT 1 FROM users WHERE id = %s", (user_id,))
            if not cur.fetchone():
                return jsonify(error("NOT_FOUND", f"User {user_id} does not exist")), 404

            cur.execute("SELECT 1 FROM hospitals WHERE id = %s", (hospital_id,))
            if not cur.fetchone():
                return jsonify(error("NOT_FOUND", f"Hospital {hospital_id} does not exist")), 404

            cur.execute(
                "INSERT INTO user_hospitals (user_id, hospital_id) VALUES (%s, %s) "
                "RETURNING user_id, hospital_id, registered_at",
                (user_id, hospital_id),
            )
            row = cur.fetchone()
    except errors.UniqueViolation:
        return jsonify(error("CONFLICT", "User is already registered with this hospital")), 409

    row["registered_at"] = row["registered_at"].isoformat()
    return jsonify(row), 201