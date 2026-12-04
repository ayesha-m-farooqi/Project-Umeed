from flask import Blueprint, jsonify, request
from services import ai, tts
from services.assistant_db import get_user_language, log_assistant
from services.ai import _get_client, _models_to_try

bp = Blueprint("assistant", __name__, url_prefix="/api/v1/assistant")

MAX_IMAGE_BYTES = 5 * 1024 * 1024
JPEG_MAGIC = b"\xff\xd8\xff"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"

@bp.post("/extract-onboarding")
def extract_onboarding():
    data = request.get_json(silent=True) or {}
    transcript = (data.get("transcript") or "").strip()
    language = (data.get("language") or "en").strip()

    if not transcript:
        return jsonify({"error": {"code": "BAD_REQUEST", "message": "transcript is required"}}), 400

    prompt = f"""
Extract user onboarding details from this spoken transcript ({language}):
"{transcript}"

Return ONLY valid JSON with these keys:
- "name": string or null
- "phone": digits/plus phone string or null (convert spoken number words into digits)
- "disabilities": array containing only "blind" and/or "deaf"
- "contact_name": string or null
- "contact_phone": digits/plus phone string or null
"""

    for model_name in _models_to_try():
        try:
            resp = _get_client().models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    max_output_tokens=300,
                ),
            )
            parsed = json.loads(resp.text or "{}")
            disabilities = [
                d for d in (parsed.get("disabilities") or [])
                if d in ("blind", "deaf")
            ]
            return jsonify({
                "name": parsed.get("name"),
                "phone": parsed.get("phone"),
                "disabilities": disabilities,
                "contact_name": parsed.get("contact_name"),
                "contact_phone": parsed.get("contact_phone"),
            }), 200
        except Exception:
            continue

    return jsonify({"error": {"code": "SERVER_ERROR", "message": "Extraction failed"}}), 500

def err(code: str, message: str, status: int):
    return jsonify({"error": {"code": code, "message": message}}), status


def _valid_id(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value > 0


def _user_language_or_error(user_id: int):
    language = get_user_language(user_id)
    if language is None:
        return None, err("NOT_FOUND", f"User {user_id} does not exist", 404)
    return language, None


@bp.post("/chat")
def chat():
    data = request.get_json(silent=True) or {}
    user_id = data.get("user_id")
    message = (data.get("message") or "").strip()
    speak = bool(data.get("speak", False))

    if not _valid_id(user_id):
        return err("BAD_REQUEST", "user_id must be a positive integer", 400)
    if not message:
        return err("BAD_REQUEST", "message is required", 400)
    if len(message) > 2000:
        return err("BAD_REQUEST", "message is too long (max 2000 characters)", 400)

    language, error = _user_language_or_error(user_id)
    if error:
        return error

    text, _ok = ai.chat(message, language)
    audio_url = tts.synthesize(text, language) if speak else None
    log_assistant(user_id, "chat", message, text)
    return jsonify({"text": text, "audio_url": audio_url}), 200


@bp.post("/describe-image")
def describe_image():
    user_id = request.form.get("user_id", type=int)
    question = (request.form.get("question") or "").strip() or None
    file = request.files.get("image")

    if not _valid_id(user_id):
        return err("BAD_REQUEST", "user_id is required", 400)
    if file is None:
        return err("BAD_REQUEST", "image file is required", 400)

    image_bytes = file.read(MAX_IMAGE_BYTES + 1)
    if len(image_bytes) > MAX_IMAGE_BYTES:
        return err("BAD_REQUEST", "image is larger than 5 MB", 400)

    if image_bytes.startswith(JPEG_MAGIC):
        mime = "image/jpeg"
    elif image_bytes.startswith(PNG_MAGIC):
        mime = "image/png"
    else:
        return err("BAD_REQUEST", "image must be a jpg or png file", 400)

    language, error = _user_language_or_error(user_id)
    if error:
        return error

    text, _ok = ai.describe_image(image_bytes, mime, language, question)
    audio_url = tts.synthesize(text, language)
    log_assistant(user_id, "image", question or file.filename or "image", text)
    return jsonify({"text": text, "audio_url": audio_url}), 200


@bp.post("/speak")
def speak():
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()
    language = data.get("language") or "en"

    if not text:
        return err("BAD_REQUEST", "text is required", 400)
    if len(text) > 1000:
        return err("BAD_REQUEST", "text is too long (max 1000 characters)", 400)

    audio_url = tts.synthesize(text, language)
    if audio_url is None:
        return err("SERVER_ERROR", "Could not generate speech", 500)

    header_id = request.headers.get("X-User-Id", type=int)
    if _valid_id(header_id):
        log_assistant(header_id, "tts", text, audio_url)

    return jsonify({"audio_url": audio_url}), 200