"""GET /api/dashboard, GET /api/models, GET /api/health"""
import platform

import torch
from flask import Blueprint, current_app, g

from database import get_db
from models import image_history as history_model
from routes.serializers import serialize_record
from utils.auth import login_required
from utils.responses import ok

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api")


@dashboard_bp.get("/health")
def health():
    return ok({"status": "ok"})


@dashboard_bp.get("/models")
@login_required
def models():
    registry = current_app.extensions["sr_registry"]
    return ok({
        "models": registry.status(),
        "device": "cuda" if torch.cuda.is_available() and current_app.config["DEVICE"] != "cpu" else "cpu",
        "gpu_name": torch.cuda.get_device_name(0) if torch.cuda.is_available() else None,
        "torch_version": torch.__version__,
        "python_version": platform.python_version(),
    })


@dashboard_bp.get("/dashboard")
@login_required
def dashboard():
    db = get_db()
    stats = history_model.stats_for_user(db, g.user["id"])
    recent = history_model.list_for_user(db, g.user["id"], limit=6)
    registry = current_app.extensions["sr_registry"]
    model_status = registry.status()
    return ok({
        "stats": stats,
        "recent": [serialize_record(r) for r in recent],
        "models_available": sum(1 for m in model_status if m["available"]),
        "models_total": len(model_status),
    })
