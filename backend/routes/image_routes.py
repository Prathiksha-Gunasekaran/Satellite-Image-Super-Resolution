"""
Image endpoints:
  POST   /api/upload                 upload a satellite image (multipart, field 'image')
  POST   /api/preprocess             {image_id}
  POST   /api/super-resolution       {image_id, scale, model, mode}
  GET    /api/results                completed results
  GET    /api/results/<id>           one record (also used to poll progress)
  GET    /api/history                all records (?status=&search=)
  GET    /api/download/<id>          ?type=enhanced|original|bicubic|preprocessed|lr_input
  DELETE /api/history/<id>
  GET    /api/images/<id>/<kind>     inline image for <img> tags
"""
import os

from flask import Blueprint, current_app, g, request, send_from_directory

from database import get_db
from models import image_history as history_model
from routes.serializers import IMAGE_KINDS, serialize_record
from services import image_service
from services.sr_service import weights_path
from utils.auth import login_required
from utils.responses import error, ok
from utils.validators import allowed_file, parse_int

image_bp = Blueprint("images", __name__, url_prefix="/api")


def _get_record_or_404(record_id):
    rec = history_model.get(get_db(), record_id, g.user["id"])
    return rec


def _body():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


# --------------------------------------------------------------------------- #
@image_bp.post("/upload")
@login_required
def upload():
    cfg = current_app.config
    if "image" not in request.files:
        return error("No file received. Send the image in the 'image' form field.", 400)
    f = request.files["image"]
    if not f or not f.filename:
        return error("No file selected.", 400)
    if not allowed_file(f.filename, cfg["ALLOWED_EXTENSIONS"]):
        return error("Unsupported file type. Allowed: PNG, JPG, JPEG, TIFF.", 415)
    try:
        saved = image_service.save_upload(f, cfg["UPLOAD_FOLDER"], cfg["MIN_IMAGE_SIDE"])
    except image_service.ImageValidationError as exc:
        return error(str(exc), 422)

    safe_name = os.path.basename(f.filename)[:200]
    rec = history_model.create(get_db(), g.user["id"], safe_name, saved["stored_name"], saved["size"],
                               saved["width"], saved["height"], saved["preview_name"])
    return ok({"record": serialize_record(rec)}, 201, "Image uploaded successfully.")


@image_bp.post("/preprocess")
@login_required
def preprocess():
    record_id = parse_int(_body().get("image_id"))
    if record_id is None:
        return error("image_id is required.", 400)
    rec = _get_record_or_404(record_id)
    if rec is None:
        return error("Image not found.", 404)
    if rec["status"] in ("queued", "processing"):
        return error("This image is currently being processed.", 409)
    cfg = current_app.config
    try:
        name, info = image_service.preprocess(
            os.path.join(cfg["UPLOAD_FOLDER"], rec["original_image"]), cfg["OUTPUT_FOLDER"], record_id)
    except Exception as exc:  # noqa: BLE001
        return error(f"Preprocessing failed: {exc}", 500)
    if rec["preprocessed_image"] and rec["preprocessed_image"] != name:
        old = os.path.join(cfg["OUTPUT_FOLDER"], rec["preprocessed_image"])
        if os.path.isfile(old):
            os.remove(old)
    new_status = rec["status"] if rec["status"] in ("completed", "failed") else "preprocessed"
    history_model.update(get_db(), record_id, preprocessed_image=name,
                         preprocessing_info=image_service.info_to_json(info), status=new_status)
    rec = history_model.get(get_db(), record_id)
    return ok({"record": serialize_record(rec), "preprocessing": info}, message="Preprocessing complete.")


@image_bp.post("/super-resolution")
@login_required
def super_resolution():
    cfg = current_app.config
    body = _body()
    record_id = parse_int(body.get("image_id"))
    scale = parse_int(body.get("scale"), 2)
    model = str(body.get("model") or "edsr").lower()
    mode = str(body.get("mode") or "enhance").lower()

    if record_id is None:
        return error("image_id is required.", 400)
    if model not in cfg["SUPPORTED_MODELS"]:
        return error(f"Unknown model '{model}'. Use one of: {', '.join(cfg['SUPPORTED_MODELS'])}.", 400)
    if scale not in cfg["SUPPORTED_SCALES"]:
        return error(f"Unsupported scale x{scale}. Use one of: {cfg['SUPPORTED_SCALES']}.", 400)
    if mode not in ("enhance", "benchmark"):
        return error("mode must be 'enhance' or 'benchmark'.", 400)

    rec = _get_record_or_404(record_id)
    if rec is None:
        return error("Image not found.", 404)
    if rec["status"] in ("queued", "processing"):
        return error("This image is already being processed.", 409)

    if not os.path.isfile(weights_path(cfg["WEIGHTS_DIR"], model, scale)):
        return error(
            f"Model weights for {model.upper()} x{scale} are not installed. "
            f"Train the model with deep_learning/train.py (see README > Model weights), "
            f"or choose another model/scale.",
            503, code="weights_missing")

    w, h = rec["original_width"], rec["original_height"]
    if mode == "benchmark":
        w, h = w // scale, h // scale
        if min(w, h) < 8:
            return error(f"Image is too small for benchmark mode at x{scale}.", 422)
    if w * h * scale * scale > cfg["MAX_OUTPUT_PIXELS"]:
        return error(
            f"Output would be {w*scale}x{h*scale} pixels, above the limit of "
            f"{cfg['MAX_OUTPUT_PIXELS']/1e6:.0f} MP. Crop the image or use a smaller scale.", 422)

    # Preprocess automatically if the user skipped that step
    if not rec["preprocessed_image"]:
        try:
            name, info = image_service.preprocess(
                os.path.join(cfg["UPLOAD_FOLDER"], rec["original_image"]), cfg["OUTPUT_FOLDER"], record_id)
            history_model.update(get_db(), record_id, preprocessed_image=name,
                                 preprocessing_info=image_service.info_to_json(info))
        except Exception as exc:  # noqa: BLE001
            return error(f"Preprocessing failed: {exc}", 500)

    history_model.update(get_db(), record_id, status="queued", progress=0, error_message=None,
                         scale_factor=scale, model_name=model, mode=mode)
    current_app.extensions["sr_runner"].submit(record_id, model, scale, mode)
    rec = history_model.get(get_db(), record_id)
    return ok({"record": serialize_record(rec)}, 202, "Super-resolution started.")


@image_bp.get("/results")
@login_required
def results():
    rows = history_model.list_for_user(get_db(), g.user["id"], status="completed")
    return ok({"results": [serialize_record(r) for r in rows]})


@image_bp.get("/results/<int:record_id>")
@login_required
def result_detail(record_id):
    rec = _get_record_or_404(record_id)
    if rec is None:
        return error("Result not found.", 404)
    return ok({"record": serialize_record(rec)})


@image_bp.get("/history")
@login_required
def history():
    status = request.args.get("status") or None
    search = (request.args.get("search") or "").strip() or None
    rows = history_model.list_for_user(get_db(), g.user["id"], status=status, search=search)
    return ok({"history": [serialize_record(r) for r in rows]})


@image_bp.delete("/history/<int:record_id>")
@login_required
def delete_history(record_id):
    rec = _get_record_or_404(record_id)
    if rec is None:
        return error("Record not found.", 404)
    if rec["status"] in ("queued", "processing"):
        return error("Cannot delete while the image is being processed. Try again when it finishes.", 409)
    cfg = current_app.config
    for col, folder_key in IMAGE_KINDS.values():
        if rec[col]:
            path = os.path.join(cfg[folder_key], rec[col])
            if os.path.isfile(path):
                try:
                    os.remove(path)
                except OSError:
                    pass
    history_model.delete(get_db(), record_id, g.user["id"])
    return ok(message="Record deleted.")


def _send_kind(record_id, kind, as_attachment):
    if kind not in IMAGE_KINDS:
        return error(f"Unknown image type '{kind}'.", 400)
    rec = _get_record_or_404(record_id)
    if rec is None:
        return error("Image not found.", 404)
    col, folder_key = IMAGE_KINDS[kind]
    if not rec[col]:
        return error(f"No {kind.replace('_', ' ')} image is available for this record.", 404)
    folder = current_app.config[folder_key]
    if not os.path.isfile(os.path.join(folder, rec[col])):
        return error("The image file is missing on the server.", 410)

    download_name = None
    if as_attachment:
        base = os.path.splitext(rec["original_filename"])[0]
        ext = os.path.splitext(rec[col])[1]
        suffix = {
            "enhanced": f"_{(rec['model_name'] or 'sr')}_x{rec['scale_factor']}",
            "bicubic": f"_bicubic_x{rec['scale_factor']}",
            "preprocessed": "_preprocessed",
            "lr_input": f"_lowres_x{rec['scale_factor']}",
            "original": "",
            "preview": "_preview",
        }[kind]
        download_name = f"{base}{suffix}{ext}"
    resp = send_from_directory(folder, rec[col], as_attachment=as_attachment, download_name=download_name)
    resp.headers["Cache-Control"] = "private, max-age=3600"
    return resp


@image_bp.get("/download/<int:record_id>")
@login_required
def download(record_id):
    return _send_kind(record_id, request.args.get("type", "enhanced"), as_attachment=True)


@image_bp.get("/images/<int:record_id>/<kind>")
@login_required
def image_inline(record_id, kind):
    return _send_kind(record_id, kind, as_attachment=False)
