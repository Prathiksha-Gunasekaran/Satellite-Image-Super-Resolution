"""Upload handling and image preprocessing."""
import json
import os
import uuid

import numpy as np

from deep_learning.image_utils import load_image_rgb, save_image_rgb

BROWSER_FORMATS = {"png", "jpg", "jpeg"}


class ImageValidationError(ValueError):
    pass


def save_upload(file_storage, upload_folder, min_side):
    """
    Save an uploaded file under a random name and verify it is a readable image.
    Returns dict with stored_name, size, width, height, preview_name.
    """
    original = file_storage.filename or "image"
    ext = original.rsplit(".", 1)[-1].lower()
    stored_name = f"{uuid.uuid4().hex}.{ext}"
    path = os.path.join(upload_folder, stored_name)
    file_storage.save(path)
    size = os.path.getsize(path)

    try:
        rgb, _ = load_image_rgb(path)
    except Exception as exc:  # noqa: BLE001 - any decoder error means invalid image
        os.remove(path)
        raise ImageValidationError(f"The file could not be read as an image ({exc.__class__.__name__}).")
    if rgb is None or rgb.ndim != 3:
        os.remove(path)
        raise ImageValidationError("The file could not be read as an image.")
    h, w = rgb.shape[:2]
    if min(h, w) < min_side:
        os.remove(path)
        raise ImageValidationError(f"Image is too small ({w}x{h}). Minimum side is {min_side}px.")

    preview_name = None
    if ext not in BROWSER_FORMATS:
        # Browsers cannot display TIFF: keep a PNG copy for previews.
        preview_name = f"{os.path.splitext(stored_name)[0]}_preview.png"
        save_image_rgb(rgb, os.path.join(upload_folder, preview_name))

    return {"stored_name": stored_name, "size": size, "width": w, "height": h, "preview_name": preview_name}


def preprocess(original_path, output_folder, record_id):
    """
    Module 5 - preprocessing:
      * read the satellite image (8/16-bit, 1-N bands, PNG/JPEG/TIFF)
      * convert to 8-bit 3-channel RGB (percentile stretch for >8-bit data)
      * compute normalised [0,1] statistics (the network input is pixel/255)
      * save the model-ready image as lossless PNG
    Returns (preprocessed_file_name, info_dict).
    """
    rgb, info = load_image_rgb(original_path)
    norm = rgb.astype(np.float32) / 255.0  # exactly the normalisation used by the models
    info.update({
        "width": int(rgb.shape[1]),
        "height": int(rgb.shape[0]),
        "channels": 3,
        "normalization": "pixel / 255 -> [0, 1] float32",
        "channel_mean": [round(float(v), 4) for v in norm.reshape(-1, 3).mean(axis=0)],
        "channel_std": [round(float(v), 4) for v in norm.reshape(-1, 3).std(axis=0)],
        "min": round(float(norm.min()), 4),
        "max": round(float(norm.max()), 4),
    })
    if not info["conversion"]:
        info["conversion"] = ["already 8-bit RGB - no conversion needed"]
    name = f"pre_{record_id}_{uuid.uuid4().hex[:8]}.png"
    save_image_rgb(rgb, os.path.join(output_folder, name))
    return name, info


def info_to_json(info):
    return json.dumps(info)
