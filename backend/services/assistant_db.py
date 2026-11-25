import logging
from db import get_cursor

log = logging.getLogger(__name__)


def get_user_language(user_id: int) -> str | None:
    """Returns the user's language (e.g. 'en', 'ur'), or None if user does not exist."""
    with get_cursor(commit=False) as cur:
        cur.execute("SELECT language FROM users WHERE id = %s", (user_id,))
        row = cur.fetchone()
        if row is None:
            return None
        return row["language"]


def log_assistant(user_id: int, mode: str, input_text: str, output_text: str) -> None:
    """mode is one of: chat, image, tts. Never lets a logging failure break a reply."""
    try:
        with get_cursor(commit=True) as cur:
            cur.execute(
                "INSERT INTO assistant_logs (user_id, mode, input, output, created_at) "
                "VALUES (%s, %s, %s, %s, NOW())",
                (user_id, mode, input_text, output_text),
            )
    except Exception:
        log.exception("Failed to write assistant_logs")