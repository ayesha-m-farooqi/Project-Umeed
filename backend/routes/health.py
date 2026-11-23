from flask import Blueprint, jsonify

from db import get_cursor

health_bp = Blueprint("health", __name__)


@health_bp.get("/health")
def health():
    return jsonify({"status": "ok"})


@health_bp.get("/health/db")
def health_db():
    try:
        with get_cursor(commit=False) as cur:
            cur.execute("SELECT COUNT(*) AS hospitals FROM hospitals")
            row = cur.fetchone()
        return jsonify({"status": "ok", "hospitals": row["hospitals"]})
    except Exception as e:
        return jsonify({"error": {"code": "SERVER_ERROR", "message": str(e)}}), 500