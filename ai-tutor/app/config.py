import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")
if not os.getenv("GOOGLE_API_KEY"):
    sibling_env = BASE_DIR.parent / "receipt-scanner" / ".env"
    if sibling_env.exists():
        load_dotenv(sibling_env)

GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY", "")
MODEL_NAME = os.getenv("MODEL_NAME", "gemini-2.5-flash")
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "tutor.db"
