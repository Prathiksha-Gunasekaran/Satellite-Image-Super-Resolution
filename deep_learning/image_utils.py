"""
Image loading / conversion helpers shared by training, inference and the backend.

Satellite products come in many flavours: 8-bit PNG/JPEG, 16-bit GeoTIFF,
single-band (panchromatic), RGBA, or multi-band (e.g. B,G,R,NIR). These helpers
turn any of them into an 8-bit, 3-channel RGB numpy array which the models
expect.
"""
import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = 200_000_000  # allow large satellite scenes


def _stretch_to_uint8(arr):
    """Percentile (2%-98%) contrast stretch for >8-bit or float data."""
    arr = arr.astype(np.float64)
    out = np.zeros_like(arr)
    channels = arr.shape[2] if arr.ndim == 3 else 1
    for c in range(channels):
        band = arr[..., c] if arr.ndim == 3 else arr
        finite = band[np.isfinite(band)]
        if finite.size == 0:
            continue
        lo, hi = np.percentile(finite, (2, 98))
        if hi <= lo:
            hi = lo + 1
        scaled = np.clip((band - lo) / (hi - lo), 0, 1) * 255.0
        if arr.ndim == 3:
            out[..., c] = scaled
        else:
            out = scaled
    return np.nan_to_num(out).astype(np.uint8)


def load_image_rgb(path):
    """
    Load any supported image as an RGB uint8 array (H, W, 3).

    Returns (rgb_array, info_dict) where info describes the conversion applied.
    """
    info = {"source_dtype": None, "source_channels": None, "conversion": []}

    # cv2.IMREAD_UNCHANGED keeps 16-bit depth and extra bands (works for most TIFFs)
    arr = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if arr is not None:
        if arr.ndim == 3 and arr.shape[2] >= 3:
            # OpenCV loads as BGR(A); reorder the first three bands to RGB
            arr = np.concatenate([arr[..., 2::-1], arr[..., 3:]], axis=2)
    else:
        # Fallback to Pillow (e.g. some palette images or unusual TIFFs)
        with Image.open(path) as im:
            im.seek(0)
            if im.mode in ("P", "PA", "CMYK", "YCbCr", "LAB", "HSV", "1"):
                im = im.convert("RGBA" if "A" in im.mode else "RGB")
                info["conversion"].append(f"mode converted to {im.mode}")
            arr = np.array(im)

    info["source_dtype"] = str(arr.dtype)
    info["source_channels"] = 1 if arr.ndim == 2 else int(arr.shape[2])

    # --- bit depth -> 8-bit ---
    if arr.dtype != np.uint8:
        arr = _stretch_to_uint8(arr)
        info["conversion"].append(f"{info['source_dtype']} -> uint8 (2-98% percentile stretch)")

    # --- channels -> RGB ---
    if arr.ndim == 2:
        arr = np.stack([arr] * 3, axis=2)
        info["conversion"].append("single band replicated to RGB")
    elif arr.shape[2] == 1:
        arr = np.concatenate([arr] * 3, axis=2)
        info["conversion"].append("single band replicated to RGB")
    elif arr.shape[2] == 2:
        arr = np.stack([arr[..., 0]] * 3, axis=2)
        info["conversion"].append("grey+alpha -> RGB (alpha dropped)")
    elif arr.shape[2] == 4:
        arr = arr[..., :3]
        info["conversion"].append("4th band (alpha/NIR) dropped")
    elif arr.shape[2] > 4:
        info["conversion"].append(f"{arr.shape[2]} bands -> first 3 used as RGB")
        arr = arr[..., :3]

    return np.ascontiguousarray(arr), info


def save_image_rgb(arr, path):
    """Save an RGB uint8 array to disk (format from extension)."""
    Image.fromarray(arr).save(str(path))


def bicubic_resize(arr, width, height):
    """Bicubic resize with Pillow (the standard SR degradation/baseline)."""
    return np.array(Image.fromarray(arr).resize((width, height), Image.BICUBIC))


def modcrop(arr, scale):
    """Crop so height and width are divisible by scale."""
    h, w = arr.shape[:2]
    return arr[: h - h % scale, : w - w % scale, ...]
