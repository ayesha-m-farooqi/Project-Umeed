import logging
import os
import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from dotenv import load_dotenv
from google import genai
from google.genai import errors, types

load_dotenv()

log = logging.getLogger(__name__)

PRIMARY_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
BACKUP_MODELS = [
    "gemini-3.8-flash",
]

LANG_NAMES = {
    "ur": "Urdu",
    "en": "English",
    "si": "Sinhala",
    "ta": "Tamil",
}

FALLBACK = {
    "ur": "معاف کیجیے، جواب نہیں مل سکا۔ براہ کرم دوبارہ کوشش کریں۔",
    "en": "Sorry, I could not answer that. Please try again.",
}

SYSTEM_PROMPT = """You are Umeed, a calm, kind voice assistant for people with disabilities in Pakistan and Sri Lanka. Your answers are read aloud.
- Answer in 1 to 3 short, simple sentences.
- Reply strictly in {language} using plain spoken text only.
- Do not include markdown, bullet points, emojis, parentheses, notes, or translations.
- If the user may be in danger or hurt, tell them to press the SOS button or say "help".
- Do not diagnose illness or give medicine doses. Suggest contacting family or a doctor, though reading visible label text on packaging is helpful.
- If you are unsure, say so briefly.
- The current time in Pakistan is {now}."""

IMAGE_SYSTEM_PROMPT = (
    "You are Umeed, describing images aloud for a blind or low-vision user. "
    "Reply strictly in {language} using plain spoken text only. "
    "Never include parenthetical notes, formatting instructions, transliteration notes, markdown, or numbered labels."
)

IMAGE_PROMPT = (
    "Describe this image for a blind person in {language}. "
    "Put the most important thing first. "
    "Mention people, any readable text, and obstacles. "
    "Use at most 3 short sentences in plain text only."
)

_client = None


def _get_client() -> genai.Client:
    global _client
    if _client is None:
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY is not set")
        _client = genai.Client(api_key=api_key)
    return _client


def _clean(text: str) -> str:
    """Remove markdown symbols and extra whitespace that would be read aloud awkwardly."""
    cleaned = re.sub(r"[*#`_>~]", "", text or "")
    return re.sub(r"\s+", " ", cleaned).strip()


def _fallback(language: str) -> str:
    return FALLBACK.get(language, FALLBACK["en"])


def _now_pk() -> str:
    try:
        tz = ZoneInfo("Asia/Karachi")
    except Exception:
        tz = timezone(timedelta(hours=5))
    return datetime.now(tz).strftime("%I:%M %p, %A %d %B %Y")


def _models_to_try() -> list[str]:
    ordered = [PRIMARY_MODEL] + [m for m in BACKUP_MODELS if m != PRIMARY_MODEL]
    seen = set()
    unique = []
    for m in ordered:
        if m and m not in seen:
            seen.add(m)
            unique.append(m)
    return unique


def _generate_with_fallback(
    contents,
    config: types.GenerateContentConfig,
    label: str,
    language: str,
) -> tuple[str, bool]:
    last_exc = None
    for model_name in _models_to_try():
        try:
            resp = _get_client().models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
            text = _clean(resp.text)
            if text:
                return text, True
        except errors.APIError as exc:
            last_exc = exc
            if exc.code in (404, 503):
                log.warning("Model %s returned %s for %s, trying next model", model_name, exc.code, label)
                continue
            log.exception("Gemini %s API error on %s", label, model_name)
            return _fallback(language), False
        except Exception:
            log.exception("Gemini %s failed on %s", label, model_name)
            return _fallback(language), False

    if last_exc is not None:
        log.exception("All Gemini models failed for %s", label, exc_info=last_exc)
    return _fallback(language), False


def chat(message: str, language: str = "en") -> tuple[str, bool]:
    """Returns (text, ok). Falls back to a spoken-friendly message on errors."""
    lang_name = LANG_NAMES.get(language, "English")
    config = types.GenerateContentConfig(
        system_instruction=SYSTEM_PROMPT.format(
            language=lang_name,
            now=_now_pk(),
        ),
        max_output_tokens=400,
    )
    return _generate_with_fallback(message, config, "chat", language)


def describe_image(
    image_bytes: bytes,
    mime: str,
    language: str = "en",
    question: str | None = None,
) -> tuple[str, bool]:
    """Describes an image for a blind user in plain text."""
    lang_name = LANG_NAMES.get(language, "English")
    prompt = IMAGE_PROMPT.format(language=lang_name)
    if question:
        prompt = f"{prompt} The user also asks: {question}"

    contents = [
        types.Part.from_bytes(data=image_bytes, mime_type=mime),
        prompt,
    ]
    config = types.GenerateContentConfig(
        system_instruction=IMAGE_SYSTEM_PROMPT.format(language=lang_name),
        max_output_tokens=400,
    )
    return _generate_with_fallback(contents, config, "image description", language)