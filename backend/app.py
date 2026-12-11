"""
Flask application entry point.

    cd backend
    python app.py

The API is then available at http://127.0.0.1:5000/api
"""
import os
import sys

from flask import Flask
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

# Make the project root importable so that `deep_learning` can be used as a package.
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BACKEND_DIR)
for p in (BACKEND_DIR, PROJECT_ROOT):
    if p not in sys.path:
        sys.path.insert(0, p)

from config import Config  # noqa: E402
from database import init_app as init_database  # noqa: E402
from routes import ALL_BLUEPRINTS  # noqa: E402
from services.sr_service import ModelRegistry, SRJobRunner  # noqa: E402
from utils.responses import error  # noqa: E402


def create_app(overrides=None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if overrides:
        app.config.update(overrides)
    app.config["MAX_CONTENT_LENGTH"] = app.config["MAX_UPLOAD_MB"] * 1024 * 1024

    for key in ("UPLOAD_FOLDER", "OUTPUT_FOLDER", "WEIGHTS_DIR"):
        os.makedirs(app.config[key], exist_ok=True)

    CORS(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
         supports_credentials=False, expose_headers=["Content-Disposition"])

    init_database(app)

    registry = ModelRegistry(app.config["WEIGHTS_DIR"], app.config["SUPPORTED_MODELS"],
                             app.config["SUPPORTED_SCALES"], device=app.config["DEVICE"],
                             tile=app.config["TILE_SIZE"])
    app.extensions["sr_registry"] = registry
    app.extensions["sr_runner"] = SRJobRunner(registry, app.config["DATABASE_PATH"],
                                              app.config["UPLOAD_FOLDER"], app.config["OUTPUT_FOLDER"])

    for bp in ALL_BLUEPRINTS:
        app.register_blueprint(bp)

    # ---- JSON error handlers ----
    @app.errorhandler(413)
    def too_large(_e):
        return error(f"File is too large. Maximum upload size is {app.config['MAX_UPLOAD_MB']} MB.", 413)

    @app.errorhandler(HTTPException)
    def http_error(e):
        return error(e.description or e.name, e.code)

    @app.errorhandler(Exception)
    def unhandled(e):
        app.logger.exception("Unhandled error")
        return error("Internal server error. Check the backend console for details.", 500)

    @app.get("/")
    def index():
        return {"name": "Satellite Super Resolution API", "health": "/api/health",
                "frontend": "http://localhost:5173"}

    return app


if __name__ == "__main__":
    application = create_app()
    cfg = application.config
    status = application.extensions["sr_registry"].status()
    available = [f"{m['model'].upper()} x{m['scale']}" for m in status if m["available"]]
    print("=" * 64)
    print(" Satellite Super Resolution API")
    print(f" URL:      http://{cfg['HOST']}:{cfg['PORT']}/api/health")
    print(f" Database: {cfg['DATABASE_PATH']}")
    print(f" Weights:  {cfg['WEIGHTS_DIR']}")
    print(f" Models available: {', '.join(available) if available else 'NONE - see README > Model weights'}")
    print("=" * 64)
    # use_reloader=False: the reloader would start the background worker twice
    application.run(host=cfg["HOST"], port=cfg["PORT"], debug=cfg["DEBUG"], use_reloader=False, threaded=True)
