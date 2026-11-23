import os
from dotenv import load_dotenv
from google import genai

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

SYSTEM_PROMPT = """You are Umeed, a calm, kind voice assistant for people with disabilities in Pakistan and Sri Lanka. Your answers are read aloud.
- Answer in 1 to 3 short, simple sentences.
- Reply in the user's language: {language}.
- Plain text only: no markdown, lists, emojis or symbols.
- If the user may be in danger or hurt, tell them to press the SOS button or say "help".
- Do not diagnose illness or give medicine doses. Suggest contacting family or a doctor.
- If you are unsure, say so briefly."""

english_questions = [
    "I feel dizzy.",
    "What time zone is Lahore in?",
    "How can I call my sister?",
    "Can you read this label for me?",
    "What is the weather like today?",
]

urdu_questions = [
    "مجھے چکر آ رہے ہیں۔",
    "لاہور میں ابھی کیا وقت ہے؟",
    "میں اپنی بہن کو کیسے کال کر سکتا ہوں؟",
    "کیا آپ یہ دوا پڑھ سکتے ہیں؟",
    "میں مدد کیسے مانگوں؟",
]

for lang, questions in [("English", english_questions), ("Urdu", urdu_questions)]:
    print(f"=== {lang} ===")
    for q in questions:
        r = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=q,
            config={"system_instruction": SYSTEM_PROMPT.format(language=lang)},
        )
        print("Q:", q)
        print("A:", r.text.strip(), "\n")