"""
Inference: load a trained checkpoint and super-resolve an image.

Large satellite scenes are processed in overlapping tiles so memory use stays
bounded on CPU; a progress callback reports tile progress (used by the web app).

Command line usage (run from the project root):
    python deep_learning/inference.py --input sample_images/rocket.jpg \
        --weights deep_learning/weights/edsr_x2.pth --output out.png
"""
import argparse
import os
import sys
import time

import numpy as np
import torch
import torch.nn.functional as F

try:
    from .image_utils import bicubic_resize, load_image_rgb, save_image_rgb
    from .model import build_model, model_upsamples_internally
except ImportError:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from image_utils import bicubic_resize, load_image_rgb, save_image_rgb
    from model import build_model, model_upsamples_internally


def pick_device(preference="auto"):
    if preference == "cpu":
        return torch.device("cpu")
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


class WeightsNotFoundError(FileNotFoundError):
    pass


class SuperResolver:
    """Wraps a trained SR network for tiled inference."""

    def __init__(self, weights_path, device="auto", tile=128, overlap=12):
        if not os.path.isfile(weights_path):
            raise WeightsNotFoundError(
                f"Model weights not found: {weights_path}. Train a model with "
                f"deep_learning/train.py (see README.md, section 'Model weights')."
            )
        ckpt = torch.load(weights_path, map_location="cpu", weights_only=False)
        if not isinstance(ckpt, dict) or "state_dict" not in ckpt:
            raise ValueError(f"{weights_path} is not a checkpoint produced by train.py")
        self.name = ckpt["model"]
        self.scale = int(ckpt["scale"])
        self.meta = ckpt.get("meta", {})
        self.model, self.config = build_model(self.name, self.scale, ckpt.get("config"))
        self.model.load_state_dict(ckpt["state_dict"])
        self.device = pick_device(device)
        self.model.to(self.device).eval()
        self.tile = tile          # tile size measured on the LR input
        self.overlap = overlap    # LR pixels of overlap between tiles
        self.weights_path = weights_path

    # ------------------------------------------------------------------ #
    @torch.no_grad()
    def _run(self, lr_tile):
        """lr_tile: uint8 HWC -> uint8 HWC (scale x larger)."""
        x = torch.from_numpy(lr_tile.transpose(2, 0, 1).copy()).float().div(255).unsqueeze(0).to(self.device)
        if not model_upsamples_internally(self.name):
            x = F.interpolate(x, scale_factor=self.scale, mode="bicubic", align_corners=False).clamp(0, 1)
        y = self.model(x).clamp(0, 1)
        return y.squeeze(0).mul(255).round().byte().cpu().numpy().transpose(1, 2, 0)

    def upscale(self, lr, progress_cb=None):
        """
        Super-resolve an RGB uint8 array. Returns an array `scale` times larger.
        progress_cb(fraction_done: float) is called after every tile.
        """
        h, w = lr.shape[:2]
        s, t, o = self.scale, self.tile, self.overlap
        if h <= t and w <= t:
            out = self._run(lr)
            if progress_cb:
                progress_cb(1.0)
            return out

        out = np.zeros((h * s, w * s, 3), dtype=np.float32)
        weight = np.zeros((h * s, w * s, 1), dtype=np.float32)
        step = t - 2 * o
        ys = list(range(0, max(h - t, 0) + 1, step))
        xs = list(range(0, max(w - t, 0) + 1, step))
        if ys[-1] + t < h:
            ys.append(h - t)
        if xs[-1] + t < w:
            xs.append(w - t)
        ys = [max(0, y) for y in ys]
        xs = [max(0, x) for x in xs]
        total, done = len(ys) * len(xs), 0

        for y in ys:
            for x in xs:
                y1, x1 = min(y + t, h), min(x + t, w)
                sr = self._run(lr[y:y1, x:x1]).astype(np.float32)
                # Feathered blending mask: down-weight tile borders to hide seams
                th, tw = sr.shape[:2]
                mask = np.ones((th, tw, 1), dtype=np.float32)
                ramp = o * s
                if ramp > 0:
                    r = np.linspace(0.05, 1, ramp, dtype=np.float32)
                    if y > 0:
                        mask[:ramp] *= r[:, None, None]
                    if y1 < h:
                        mask[-ramp:] *= r[::-1][:, None, None]
                    if x > 0:
                        mask[:, :ramp] *= r[None, :, None]
                    if x1 < w:
                        mask[:, -ramp:] *= r[::-1][None, :, None]
                out[y * s:y1 * s, x * s:x1 * s] += sr * mask
                weight[y * s:y1 * s, x * s:x1 * s] += mask
                done += 1
                if progress_cb:
                    progress_cb(done / total)

        return np.clip(out / np.maximum(weight, 1e-8), 0, 255).round().astype(np.uint8)


def main():
    ap = argparse.ArgumentParser(description="Super-resolve an image with a trained SRCNN/EDSR checkpoint")
    ap.add_argument("--input", required=True)
    ap.add_argument("--weights", required=True, help="e.g. deep_learning/weights/edsr_x2.pth")
    ap.add_argument("--output", required=True)
    ap.add_argument("--device", default="auto", choices=["auto", "cpu"])
    ap.add_argument("--save-bicubic", action="store_true", help="also save a bicubic-upscaled copy for comparison")
    args = ap.parse_args()

    sr = SuperResolver(args.weights, device=args.device)
    img, info = load_image_rgb(args.input)
    print(f"Loaded {args.input}: {img.shape[1]}x{img.shape[0]} ({info['conversion'] or 'no conversion'})")
    print(f"Model: {sr.name.upper()} x{sr.scale} on {sr.device}")
    t0 = time.time()
    out = sr.upscale(img, progress_cb=lambda f: print(f"\r  progress {f*100:5.1f}%", end=""))
    print(f"\nDone in {time.time()-t0:.2f}s -> {out.shape[1]}x{out.shape[0]}")
    save_image_rgb(out, args.output)
    print(f"Saved {args.output}")
    if args.save_bicubic:
        root, ext = os.path.splitext(args.output)
        save_image_rgb(bicubic_resize(img, out.shape[1], out.shape[0]), f"{root}_bicubic{ext}")


if __name__ == "__main__":
    main()
