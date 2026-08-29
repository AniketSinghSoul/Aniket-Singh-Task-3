import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env file from root
BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env", override=True)

# API Keys
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY", "").strip() or os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip() or GOOGLE_API_KEY
IMAGE_API_KEY = os.getenv("IMAGE_API_KEY", "").strip() or GOOGLE_API_KEY

# API Configuration
IMAGE_API_URL = os.getenv("IMAGE_API_URL", "https://image.pollinations.ai/prompt").strip()
IMAGE_API_MODEL = os.getenv("IMAGE_API_MODEL", "imagen-3.0-generate-002").strip()

# Timeouts
IMAGE_CONNECT_TIMEOUT = int(os.getenv("IMAGE_CONNECT_TIMEOUT", "5"))
IMAGE_READ_TIMEOUT = int(os.getenv("IMAGE_READ_TIMEOUT", "60"))

# Directories
GENERATED_IMAGES_DIR = BASE_DIR / "generated_images"
GENERATED_IMAGES_DIR.mkdir(exist_ok=True)

STATIC_DIR = BASE_DIR / "backend" / "static"
STATIC_DIR.mkdir(exist_ok=True)

DEMO_IMAGES_DIR = STATIC_DIR / "demo_images"
DEMO_IMAGES_DIR.mkdir(exist_ok=True)

# Helper to check if API is configured
def is_api_configured() -> bool:
    return bool(IMAGE_API_KEY or GOOGLE_API_KEY or GEMINI_API_KEY)

def set_google_api_key(key: str):
    global GOOGLE_API_KEY, GEMINI_API_KEY, IMAGE_API_KEY
    clean_key = key.strip()
    GOOGLE_API_KEY = clean_key
    GEMINI_API_KEY = clean_key
    if not IMAGE_API_KEY or IMAGE_API_KEY == "enabled":
        IMAGE_API_KEY = clean_key
    
    # Save to .env file
    env_path = BASE_DIR / ".env"
    lines = []
    if env_path.exists():
        with open(env_path, "r", encoding="utf-8") as f:
            lines = f.readlines()
    
    updated = False
    new_lines = []
    for line in lines:
        if line.startswith("GOOGLE_API_KEY=") or line.startswith("GEMINI_API_KEY="):
            continue
        new_lines.append(line)
    
    new_lines.append(f"\nGOOGLE_API_KEY={clean_key}\n")
    new_lines.append(f"GEMINI_API_KEY={clean_key}\n")
    if clean_key:
        new_lines.append(f"IMAGE_API_KEY={clean_key}\n")
    
    with open(env_path, "w", encoding="utf-8") as f:
        f.writelines(new_lines)

