from flask import Blueprint, jsonify

Health_bp = Blueprint('health', __name__)

@Health_bp.get("/health")
def health():
    return jsonify({"status": "healthy"}), 200