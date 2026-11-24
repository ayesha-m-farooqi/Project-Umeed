from flask import Blueprint, jsonify, request

from db import get_cursor
from models import ALERT_TYPES, error
from routes.hospitals import distance_km
from services.notify import notify_alert

alerts_bp = Blueprint("alerts", __name__)

COUNTDOWN_SECONDS = 10


def valid_coord(value, low, high):
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and low <= value <= high
    )


def state_error(cur, alert_id):
    """Why an update failed: the alert doesn't exist, or it isn't pending anymore."""
    cur.execute("SELECT status FROM alerts WHERE id = %s", (alert_id,))
    row = cur.fetchone()
    if not row:
        return jsonify(error("NOT_FOUND", f"Alert {alert_id} does not exist")), 404
    return jsonify(error("CONFLICT", f"Alert is already {row['status']}")), 409


@alerts_bp.post("/alerts")
def create_alert():
    data = request.get_json(silent=True) or {}
    user_id = data.get("user_id")
    alert_type = data.get("type")
    lat = data.get("lat")
    lng = data.get("lng")

    if not isinstance(user_id, int) or isinstance(user_id, bool):
        return jsonify(error("BAD_REQUEST", "user_id is required and must be a whole number")), 400
    if alert_type not in ALERT_TYPES:
        return jsonify(error("BAD_REQUEST", "type must be one of: " + ", ".join(ALERT_TYPES))), 400
    if (lat is None) != (lng is None):
        return jsonify(error("BAD_REQUEST", "send both lat and lng, or neither")), 400
    if lat is not None and not (valid_coord(lat, -90, 90) and valid_coord(lng, -180, 180)):
        return jsonify(error("BAD_REQUEST", "lat must be -90 to 90 and lng -180 to 180")), 400

    with get_cursor() as cur:
        cur.execute("SELECT 1 FROM users WHERE id = %s", (user_id,))
        if not cur.fetchone():
            return jsonify(error("NOT_FOUND", f"User {user_id} does not exist")), 404
        cur.execute(
            "INSERT INTO alerts (user_id, type, lat, lng) VALUES (%s, %s, %s, %s) "
            "RETURNING id, status",
            (user_id, alert_type, lat, lng),
        )
        alert = cur.fetchone()

    return jsonify({
        "id": alert["id"],
        "status": alert["status"],
        "countdown_seconds": COUNTDOWN_SECONDS,
    }), 201


@alerts_bp.post("/alerts/<int:alert_id>/cancel")
def cancel_alert(alert_id):
    with get_cursor() as cur:
        cur.execute(
            "UPDATE alerts SET status = 'cancelled' "
            "WHERE id = %s AND status = 'pending' RETURNING id, status",
            (alert_id,),
        )
        row = cur.fetchone()
        if not row:
            return state_error(cur, alert_id)

    return jsonify(row)


@alerts_bp.post("/alerts/<int:alert_id>/confirm")
def confirm_alert(alert_id):
    with get_cursor() as cur:
        cur.execute(
            "UPDATE alerts SET status = 'confirmed' "
            "WHERE id = %s AND status = 'pending' "
            "RETURNING id, user_id, lat, lng, status",
            (alert_id,),
        )
        alert = cur.fetchone()
        if not alert:
            return state_error(cur, alert_id)

        cur.execute(
            "SELECT id, name, phone FROM contacts WHERE user_id = %s ORDER BY priority, id",
            (alert["user_id"],),
        )
        contacts = cur.fetchall()

        cur.execute(
            "SELECT h.id, h.name, h.phone, h.lat, h.lng FROM user_hospitals uh "
            "JOIN hospitals h ON h.id = uh.hospital_id "
            "WHERE uh.user_id = %s ORDER BY uh.registered_at",
            (alert["user_id"],),
        )
        hospitals = cur.fetchall()

    # Pick the registered hospital closest to the alert; if there is no location, the first one
    hospital = None
    if hospitals:
        hospital = hospitals[0]
        if alert["lat"] is not None:
            hospital = min(
                hospitals,
                key=lambda h: distance_km(alert["lat"], alert["lng"], h["lat"], h["lng"]),
            )

    notified = notify_alert(alert, contacts, hospital)
    return jsonify({"id": alert["id"], "status": alert["status"], "notified": notified})


@alerts_bp.get("/users/<int:user_id>/alerts")
def list_alerts(user_id):
    with get_cursor(commit=False) as cur:
        cur.execute("SELECT 1 FROM users WHERE id = %s", (user_id,))
        if not cur.fetchone():
            return jsonify(error("NOT_FOUND", f"User {user_id} does not exist")), 404
        cur.execute(
            "SELECT id, type, lat, lng, status, created_at FROM alerts "
            "WHERE user_id = %s ORDER BY created_at DESC, id DESC",
            (user_id,),
        )
        alerts = cur.fetchall()

    for a in alerts:
        a["created_at"] = a["created_at"].isoformat()
    return jsonify(alerts)