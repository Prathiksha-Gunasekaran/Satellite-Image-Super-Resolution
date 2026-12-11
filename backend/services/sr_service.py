"""
Super-resolution service: model registry + background job execution.

Jobs run on a single background worker thread (one image at a time) so that
CPU-only machines are not overloaded. The web request returns immediately
with status 'queued'; the frontend polls /api/results/<id> for progress.
"""
import datetime as dt
import os
import threading
import time
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor

import torch

from database.db import connect
from deep_learning.image_utils import bicubic_resize, load_image_rgb, modcrop, save_image_rgb
from deep_learning.inference import SuperResolver, WeightsNotFoundError
from deep_learning.metrics import psnr, ssim
from models import image_history as history_model

MODEL_LABELS = {
    "edsr": "EDSR (Enhanced Deep Residual Network)",
    "srcnn": "SRCNN (Super-Resolution CNN)",
}


def weights_path(weights_dir, model, scale):
    return os.path.join(weights_dir, f"{model}_x{scale}.pth")


class ModelRegistry:
    """Loads and caches SuperResolver instances; reports which weights exist."""

    def __init__(self, weights_dir, models, scales, device="auto", tile=128):
        self.weights_dir = weights_dir
        self.models = models
        self.scales = scales
        self.device = device
        self.tile = tile
        self._cache = {}
        self._meta_cache = {}
        self._lock = threading.Lock()

    def status(self):
        items = []
        for m in self.models:
            for s in self.scales:
                p = weights_path(self.weights_dir, m, s)
                entry = {"model": m, "label": MODEL_LABELS.get(m, m), "scale": s,
                         "available": os.path.isfile(p), "weights_file": os.path.basename(p)}
                if entry["available"]:
                    entry["meta"] = self._read_meta(p)
                items.append(entry)
        return items

    def _read_meta(self, path):
        mtime = os.path.getmtime(path)
        cached = self._meta_cache.get(path)
        if cached and cached[0] == mtime:
            return cached[1]
        try:
            ck = torch.load(path, map_location="cpu", weights_only=False)
            meta = dict(ck.get("meta", {}))
            meta["config"] = ck.get("config")
            meta["parameters"] = int(sum(v.numel() for k, v in ck["state_dict"].items()
                                         if "mean" not in k.split(".")[0]))
        except Exception as exc:  # noqa: BLE001
            meta = {"error": f"Could not read checkpoint: {exc}"}
        self._meta_cache[path] = (mtime, meta)
        return meta

    def get(self, model, scale):
        p = weights_path(self.weights_dir, model, scale)
        if not os.path.isfile(p):
            raise WeightsNotFoundError(
                f"No trained weights for {model.upper()} x{scale} "
                f"(expected deep_learning/weights/{os.path.basename(p)}). "
                f"Train one with deep_learning/train.py - see README, section 'Model weights'."
            )
        key = (model, scale)
        mtime = os.path.getmtime(p)
        with self._lock:
            cached = self._cache.get(key)
            if cached is None or cached[0] != mtime:  # reload if weights were retrained
                cached = (mtime, SuperResolver(p, device=self.device, tile=self.tile))
                self._cache[key] = cached
            return cached[1]


class SRJobRunner:
    def __init__(self, registry, db_path, upload_folder, output_folder):
        self.registry = registry
        self.db_path = db_path
        self.upload_folder = upload_folder
        self.output_folder = output_folder
        self.executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="sr-worker")

    def submit(self, record_id, model, scale, mode):
        return self.executor.submit(self._run, record_id, model, scale, mode)

    # ------------------------------------------------------------------ #
    def _run(self, record_id, model, scale, mode):
        conn = connect(self.db_path)
        try:
            rec = history_model.get(conn, record_id)
            if rec is None:
                return  # deleted while queued
            history_model.update(conn, record_id, status="processing", progress=0.02, error_message=None)
            sr = self.registry.get(model, scale)

            # input: the preprocessed (8-bit RGB) image
            src_name = rec["preprocessed_image"]
            src_path = os.path.join(self.output_folder, src_name) if src_name else \
                os.path.join(self.upload_folder, rec["original_image"])
            img, _ = load_image_rgb(src_path)
            history_model.update(conn, record_id, progress=0.05)

            tag = f"{record_id}_{uuid.uuid4().hex[:8]}"
            fields = {}
            if mode == "benchmark":
                # The uploaded image is the ground truth. Degrade it, then reconstruct it.
                hr = modcrop(img, scale)
                h, w = hr.shape[:2]
                lr = bicubic_resize(hr, w // scale, h // scale)
                net_input, target = lr, hr
                lr_name = f"lr_{tag}.png"
                save_image_rgb(lr, os.path.join(self.output_folder, lr_name))
                fields["lr_input_image"] = lr_name
            else:
                net_input, target = img, None

            last = [0.0]

            def on_progress(frac):
                now = time.time()
                if now - last[0] > 0.4 or frac >= 1.0:
                    last[0] = now
                    history_model.update(conn, record_id, progress=round(0.05 + 0.85 * frac, 3))

            t0 = time.perf_counter()
            out = sr.upscale(net_input, progress_cb=on_progress)
            elapsed = time.perf_counter() - t0

            oh, ow = out.shape[:2]
            bicubic = bicubic_resize(net_input, ow, oh)
            out_name = f"sr_{tag}_{model}_x{scale}.png"
            bic_name = f"bicubic_{tag}_x{scale}.png"
            save_image_rgb(out, os.path.join(self.output_folder, out_name))
            save_image_rgb(bicubic, os.path.join(self.output_folder, bic_name))

            if target is not None:
                fields.update(
                    psnr=round(psnr(target, out, border=scale), 3),
                    ssim=round(ssim(target, out, border=scale), 4),
                    bicubic_psnr=round(psnr(target, bicubic, border=scale), 3),
                    bicubic_ssim=round(ssim(target, bicubic, border=scale), 4),
                )
            else:
                fields.update(psnr=None, ssim=None, bicubic_psnr=None, bicubic_ssim=None)

            # Remove files from a previous run of the same record (re-processing)
            for old in ("enhanced_image", "bicubic_image", "lr_input_image"):
                if rec[old] and rec[old] not in (out_name, bic_name, fields.get("lr_input_image")):
                    _safe_remove(os.path.join(self.output_folder, rec[old]))
            if mode != "benchmark":
                fields["lr_input_image"] = None

            history_model.update(
                conn, record_id,
                enhanced_image=out_name, bicubic_image=bic_name,
                output_width=ow, output_height=oh, scale_factor=scale, model_name=model, mode=mode,
                processing_time=round(elapsed, 3), status="completed", progress=1.0,
                processed_at=dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M:%S"),
                **fields,
            )
        except Exception as exc:  # noqa: BLE001 - report every failure to the user
            traceback.print_exc()
            msg = str(exc) if isinstance(exc, (WeightsNotFoundError, ValueError, MemoryError)) \
                else f"{exc.__class__.__name__}: {exc}"
            if isinstance(exc, MemoryError) or "out of memory" in str(exc).lower():
                msg = "Not enough memory to process this image. Try a smaller image or the x2 scale."
            try:
                history_model.update(conn, record_id, status="failed", error_message=msg[:500], progress=0)
            except Exception:  # noqa: BLE001
                pass
        finally:
            conn.close()


def _safe_remove(path):
    try:
        if path and os.path.isfile(path):
            os.remove(path)
    except OSError:
        pass
