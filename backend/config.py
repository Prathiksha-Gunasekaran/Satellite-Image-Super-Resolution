"""
Application configuration. Values can be overridden with environment variables
(or a backend/.env file, see .env.example).
"""
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)


def _load_dotenv():
    """Minimal .env loader (avoids an extra dependency)."""
    path = os.path.join(BASE_DIR, ".env")
    if not os.path.isfile(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv()


class Config:
    # --- server ---
    HOST = os.environ.get("HOST", "127.0.0.1")
    PORT = int(os.environ.get("PORT", 5000))
    DEBUG = os.environ.get("FLASK_DEBUG", "0") == "1"
    CORS_ORIGINS = [o.strip() for o in os.environ.get(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]

    # --- storage ---
    DATABASE_PATH = os.environ.get("DATABASE_PATH", os.path.join(BASE_DIR, "database", "satellite_sr.db"))
    UPLOAD_FOLDER = os.environ.get("UPLOAD_FOLDER", os.path.join(BASE_DIR, "uploads"))
    OUTPUT_FOLDER = os.environ.get("OUTPUT_FOLDER", os.path.join(BASE_DIR, "outputs"))
    WEIGHTS_DIR = os.environ.get("WEIGHTS_DIR", os.path.join(PROJECT_ROOT, "deep_learning", "weights"))

    # --- uploads ---
    MAX_UPLOAD_MB = int(os.environ.get("MAX_UPLOAD_MB", 25))
    MAX_CONTENT_LENGTH = MAX_UPLOAD_MB * 1024 * 1024
    ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "tif", "tiff"}
    MIN_IMAGE_SIDE = 16  # px

    # --- processing ---
    SUPPORTED_MODELS = ("edsr", "srcnn")
    SUPPORTED_SCALES = (2, 4)
    # Upper bound on output size (width*height) to keep CPU time and RAM sensible.
    MAX_OUTPUT_PIXELS = int(os.environ.get("MAX_OUTPUT_PIXELS", 16_000_000))
    DEVICE = os.environ.get("SR_DEVICE", "auto")  # "auto" uses CUDA if available, else CPU
    TILE_SIZE = int(os.environ.get("SR_TILE_SIZE", 128))

    # --- auth ---
    TOKEN_EXPIRY_HOURS = int(os.environ.get("TOKEN_EXPIRY_HOURS", 24))
