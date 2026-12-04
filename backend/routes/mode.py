import base64
import json
from flask import Blueprint, jsonify, request
from google.genai import types
from db import get_cursor
from services.ai import _get_client, _models_to_try

mode_bp = Blueprint("modes", __name__)


@mode_bp.post("/vision/describe")
def describe_scene():
    data = request.get_json(silent=True) or {}
    image_b64 = data.get("image_base64") or ""
    language = (data.get("language") or "en").strip()
    user_id = data.get("user_id")

    if not image_b64:
        return jsonify({"error": {"code": "BAD_REQUEST", "message": "image_base64 is required"}}), 400

    if "," in image_b64:
        image_b64 = image_b64.split(",", 1)[1]

    try:
        img_bytes = base64.b64decode(image_b64)
    except Exception:
        return jsonify({"error": {"code": "BAD_REQUEST", "message": "Invalid base64 image"}}), 400

    lang_instruction = (
        "Respond concisely in clear Urdu so a blind user can hear hazards, obstacles, text, and surroundings quickly."
        if language == "ur"
        else "Respond concisely in clear English so a blind user can hear hazards, obstacles, text, and surroundings quickly."
    )

    for model_name in _models_to_try():
        try:
            resp = _get_client().models.generate_content(
                model=model_name,
                contents=[
                    types.Part.from_bytes(data=img_bytes, mime_type="image/jpeg"),
                    lang_instruction,
                ],
                config=types.GenerateContentConfig(max_output_tokens=220),
            )
            description = (resp.text or "").strip()
            if description:
                if isinstance(user_id, int):
                    try:
                        with get_cursor() as cur:
                            cur.execute(
                                "INSERT INTO assistant_logs (user_id, mode, input, output, created_at) "
                                "VALUES (%s, 'image', 'camera_frame', %s, NOW())",
                                (user_id, description),
                            )
                    except Exception:
                        pass
                return jsonify({"description": description}), 200
        except Exception:
            continue

    return jsonify({"error": {"code": "SERVER_ERROR", "message": "Vision model unavailable"}}), 500


@mode_bp.post("/hearing/caption")
def hearing_caption():
    data = request.get_json(silent=True) or {}
    transcript = (data.get("transcript") or "").strip()
    language = (data.get("language") or "en").strip()

    if not transcript:
        return jsonify({"error": {"code": "BAD_REQUEST", "message": "transcript is required"}}), 400

    prompt = f"""
Format this spoken audio into clear captions and sound cues for a deaf or hard-of-hearing user (language: {language}):
"{transcript}"

Return ONLY valid JSON:
{{
  "caption": "clean readable caption text",
  "sound_cue": "short label like Speech, Urgent Alert, Question, or Ambient Noise",
  "urgent": true or false
}}
"""
    for model_name in _models_to_try():
        try:
            resp = _get_client().models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    max_output_tokens=200,
                ),
            )
            parsed = json.loads(resp.text or "{}")
            return jsonify({
                "caption": parsed.get("caption") or transcript,
                "sound_cue": parsed.get("sound_cue") or "Speech",
                "urgent": bool(parsed.get("urgent", False)),
            }), 200
        except Exception:
            continue

    return jsonify({"caption": transcript, "sound_cue": "Speech", "urgent": False}), 200

    data = request.get_json(silent=True) or {}
    user_id = data.get("user_id")
    alert_type = data.get("type", "manual")
    lat = data.get("lat")
    lng = data.get("lng")

    if alert_type not in ("sound", "manual"):
        alert_type = "manual"

    if not isinstance(user_id, int):
        return jsonify({"status": "recorded_local", "type": alert_type}), 201

    with get_cursor() as cur:
        cur.execute(
            """
            INSERT INTO alerts (user_id, type, lat, lng, status, created_at)
            VALUES (%s, %s, %s, %s, 'pending', NOW())
            RETURNING id, user_id, type, lat, lng, status, created_at
            """,
            (user_id, alert_type, lat, lng),
        )
        row = dict(cur.fetchone())

        cur.execute(
            "SELECT name, phone, relation FROM contacts WHERE user_id = %s ORDER BY priority ASC",
            (user_id,),
        )
        contacts = [dict(c) for c in cur.fetchall()]

    return jsonify({"alert": row, "contacts": contacts}), 201

@mode_bp.post("/assistant/understand-user")
def understand_user_story():
    data = request.get_json(silent=True) or {}
    story = (data.get("story") or "").strip()
    language = (data.get("language") or "en").strip()

    if not story:
        return jsonify({"error": {"code": "BAD_REQUEST", "message": "story is required"}}), 400

    prompt = f"""
Analyze this user's introduction for an accessibility assistant app called Umeed:
"{story}"

Extract their profile and return ONLY valid JSON:
{{
  "name": "extracted first name or 'Friend'",
  "language": "ur" if Urdu script/language else "en",
  "disabilities": ["visual", "hearing", "mobility"],
  "primary_tab": "eyes" or "ear",
  "hands_free": true or false,
  "reply": "Short warm 1-sentence confirmation in the user's language acknowledging their needs and opening their workspace."
}}

Rules:
- Include "visual" if they mention being blind, low vision, or cannot see.
- Include "hearing" if they mention being deaf, hard of hearing, or cannot hear.
- Include "mobility" if they mention an accident, injured hand/arm, paralysis, or trouble tapping/holding a phone.
- Set "primary_tab" to "ear" if hearing is their main need; otherwise "eyes".
- Set "hands_free" to true if "visual" or "mobility" is present.
"""

    for model_name in _models_to_try():
        try:
            resp = _get_client().models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    max_output_tokens=220,
                ),
            )
            parsed = json.loads(resp.text or "{}")
            disabilities = parsed.get("disabilities") or ["visual"]
            primary_tab = parsed.get("primary_tab") or (
                "ear" if "hearing" in disabilities and "visual" not in disabilities else "eyes"
            )
            return jsonify({
                "name": parsed.get("name") or "Friend",
                "language": parsed.get("language") or language,
                "disabilities": disabilities,
                "primary_tab": primary_tab,
                "hands_free": bool(parsed.get("hands_free", True)),
                "reply": parsed.get("reply") or "Got it. Opening your personalized Umeed workspace now.",
            }), 200
        except Exception:
            continue

    # Keyword fallback if Gemini is offline
    lower = story.lower()
    disabilities = []
    if any(w in lower for w in ["blind", "see", "vision", "eyes", "نابینا", "دیکھ"]):
        disabilities.append("visual")
    if any(w in lower for w in ["deaf", "hear", "hearing", "ears", "سماعت", "سن"]):
        disabilities.append("hearing")
    if any(w in lower for w in ["hand", "accident", "arm", "move", "mobility", "ہاتھ"]):
        disabilities.append("mobility")
    if not disabilities:
        disabilities = ["visual"]

    primary_tab = "ear" if "hearing" in disabilities and "visual" not in disabilities else "eyes"
    return jsonify({
        "name": "Friend",
        "language": language,
        "disabilities": disabilities,
        "primary_tab": primary_tab,
        "hands_free": ("visual" in disabilities or "mobility" in disabilities),
        "reply": "Got it. Opening your personalized Umeed workspace now.",
    }), 200

DEMO_HOSPITALS = [
    {
        "id": "hosp-3km",
        "name": "Shalamar Care & Trauma Center",
        "distance_km": 3.0,
        "emergency_phone": "+92-42-111-000-300",
        "ambulance_desk": "Emergency & Ambulance Dispatch",
    },
    {
        "id": "hosp-2km",
        "name": "Umeed Rapid Response Hospital",
        "distance_km": 2.0,
        "emergency_phone": "+92-42-111-000-200",
        "ambulance_desk": "24/7 Trauma & Accessibility Desk",
    },
    {
        "id": "hosp-5km",
        "name": "City General Medical Complex",
        "distance_km": 5.0,
        "emergency_phone": "+92-42-111-000-500",
        "ambulance_desk": "Central Ambulance Control",
    },
]


def _pick_nearest_hospital(lat=None, lng=None):
    # Deterministic closest hospital (2 km) by default; slightly varies if GPS coords are given
    ranked = sorted(DEMO_HOSPITALS, key=lambda h: h["distance_km"])
    if lat is not None and lng is not None:
        # Small real-world-style offset adjustment while keeping nearest selection clear
        adjusted = []
        for h in DEMO_HOSPITALS:
            offset = ((abs(hash(f"{h['id']}:{round(float(lat), 2)}:{round(float(lng), 2)}")) % 7) - 3) * 0.15
            dist = max(0.5, round(h["distance_km"] + offset, 1))
            adjusted.append({**h, "distance_km": dist})
        ranked = sorted(adjusted, key=lambda h: h["distance_km"])
    return ranked[0]


@mode_bp.post("/alerts")
def create_alert():
    data = request.get_json(silent=True) or {}
    user_id = data.get("user_id")
    alert_type = data.get("type", "manual")
    reason = (data.get("reason") or "").strip()
    disabilities = data.get("disabilities") or []
    lat = data.get("lat")
    lng = data.get("lng")

    if alert_type not in ("sound", "manual"):
        alert_type = "manual"

    nearest = _pick_nearest_hospital(lat, lng)
    reg_code = f"USR #{user_id:04d}" if isinstance(user_id, int) else "REG #0134"
    need_summary = ", ".join(disabilities) if disabilities else "accessibility assistance"

    dispatch_record = {
        "registration_code": reg_code,
        "guest_mode": not isinstance(user_id, int),
        "hospital_name": nearest["name"],
        "distance_km": nearest["distance_km"],
        "emergency_phone": nearest["emergency_phone"],
        "ambulance_desk": nearest["ambulance_desk"],
        "status": "Ambulance & Emergency Desk Notified",
        "summary": f"{reg_code} ({need_summary}) in danger — {reason or alert_type} alert sent to {nearest['name']} ({nearest['distance_km']} km).",
    }

    if not isinstance(user_id, int):
        return jsonify({
            "status": "recorded_guest_dispatch",
            "type": alert_type,
            "nearest_hospital": nearest,
            "hospital_dispatch": dispatch_record,
            "contacts": [],
        }), 201

    with get_cursor() as cur:
        cur.execute(
            """
            INSERT INTO alerts (user_id, type, lat, lng, status, created_at)
            VALUES (%s, %s, %s, %s, 'pending', NOW())
            RETURNING id, user_id, type, lat, lng, status, created_at
            """,
            (user_id, alert_type, lat, lng),
        )
        row = dict(cur.fetchone())

        cur.execute(
            "SELECT name, phone, relation FROM contacts WHERE user_id = %s ORDER BY priority ASC",
            (user_id,),
        )
        contacts = [dict(c) for c in cur.fetchall()]

    return jsonify({
        "alert": row,
        "nearest_hospital": nearest,
        "hospital_dispatch": dispatch_record,
        "contacts": contacts,
    }), 201