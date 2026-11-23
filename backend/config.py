import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    DATABASE_URL = os.getenv("DATABASE_URL", "")
    GEMENI_API_KEY = os.getenv("GEMENI_API_KEY", "")
    DEBUG = os.getenv("FLASK_ENV") == "development"
    