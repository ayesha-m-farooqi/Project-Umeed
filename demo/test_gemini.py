import os
from dotenv import load_dotenv
from google import genai

load_dotenv()

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

for prompt in [
    "What time zone is Lahore in? Answer briefly.",
    "آپ کیسے ہیں؟ مختصر جواب دیں۔",
]:
    r = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
    )
    print(r.text, "\n---")