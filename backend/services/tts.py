import logging
from pathlib import Path
from uuid import uuid4
from gtts import gTTS
from config import Config

log = logging.getLogger(__name__)
SUPPORTED = {"ur", "en", "si", "ta"}

MEDIA_DIR = Path(
    getattr(Config, "TTS_DIR", Path(__file__).resolve().parent.parent / "media" / "tts")
)


def synthesize(text: str, language: str = "en") -> str | None:
    """Returns a URL path like /media/tts/<uuid>.mp3, or None if TTS failed."""
    lang = language if language in SUPPORTED else "en"
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid4().hex}.mp3"
    path = MEDIA_DIR / filename
    try:
        gTTS(text, lang=lang).save(str(path))
        return f"/media/tts/{filename}"
    except Exception:
        log.exception("TTS failed")
        return None