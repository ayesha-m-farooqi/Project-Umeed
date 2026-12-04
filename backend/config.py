import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")

class Config:
    DATABASE_URL = os.getenv(
        "DATABASE_URL",
        "postgresql://postgres:%23%23post%23%23@localhost:5432/umeed",
    )
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
    DEBUG = os.getenv("FLASK_ENV") == "development"
    MEDIA_DIR = os.path.join(str(BASE_DIR), "media")
    TTS_DIR = os.path.join(MEDIA_DIR, "tts")