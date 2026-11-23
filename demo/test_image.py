import os
import sys
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

path = sys.argv[1]
mime = "image/png" if path.lower().endswith(".png") else "image/jpeg"

with open(path, "rb") as f:
    img = types.Part.from_bytes(data=f.read(), mime_type=mime)

response = client.models.generate_content(
    model="gemini-3.5-flash-lite",
    contents=[
        img,
        "Describe this image for a blind person. Most important thing first. "
        "Mention people, any text, obstacles. Max 4 short sentences. Plain text only.",
    ],
)
print(response.text)