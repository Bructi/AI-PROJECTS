import os

from dotenv import load_dotenv
from openai import OpenAI

load_dotenv()

# We use the OpenAI SDK because Google's Gemini API is fully compatible with it!
client = OpenAI(
    api_key=os.getenv("GOOGLE_API_KEY"),
    base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
)

MODEL_NAME = os.getenv("MODEL_NAME", "gemini-1.5-flash")
