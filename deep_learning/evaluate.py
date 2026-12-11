"""
Evaluate a trained checkpoint against bicubic interpolation on a test set.

Each HR test image is downscaled by the model's scale factor (bicubic), then
reconstructed by (a) bicubic upscaling and (b) the network. PSNR and SSIM are
computed against the original HR image (borders of `scale` pixels shaved, as
is standard in SR papers).

Usage (from the project root):
    python deep_learning/evaluate.py --weights deep_learning/weights/edsr_x2.pth --test-dir data/test_hr
    python deep_learning/evaluate.py --weights ... --test-dir ... --csv results.csv --save-dir eval_out
"""
import argparse
import csv
import os
import sys
import time

import numpy as np

try:
    from .dataset import SRValDataset
    from .image_utils import bicubic_resize, save_image_rgb
    from .inference import SuperResolver
    from .metrics import psnr, ssim
except ImportError:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from dataset import SRValDataset
    from image_utils import bicubic_resize, save_image_rgb
    from inference import SuperResolver
    from metrics import psnr, ssim


def main():
    ap = argparse.ArgumentParser(description="PSNR/SSIM evaluation: model vs bicubic")
    ap.add_argument("--weights", required=True)
    ap.add_argument("--test-dir", required=True)
    ap.add_argument("--csv", default=None)
    ap.add_argument("--save-dir", default=None, help="save SR outputs here")
    ap.add_argument("--max-images", type=int, default=None)
    args = ap.parse_args()

    sr = SuperResolver(args.weights)
    ds = SRValDataset(args.test_dir, sr.scale, max_images=args.max_images)
    print(f"{sr.name.upper()} x{sr.scale} | {len(ds)} test images | device {sr.device}")
    rows = []
    for lr, hr, name in ds:
        t0 = time.time()
        out = sr.upscale(lr)
        dt = time.time() - t0
        bic = bicubic_resize(lr, hr.shape[1], hr.shape[0])
        b = sr.scale
        row = {
            "image": name,
            "bicubic_psnr": psnr(hr, bic, b), "model_psnr": psnr(hr, out, b),
            "bicubic_ssim": ssim(hr, bic, b), "model_ssim": ssim(hr, out, b),
            "seconds": dt,
        }
        rows.append(row)
        print(f"{name:40s} PSNR {row['bicubic_psnr']:.2f} -> {row['model_psnr']:.2f} dB | "
              f"SSIM {row['bicubic_ssim']:.4f} -> {row['model_ssim']:.4f}")
        if args.save_dir:
            os.makedirs(args.save_dir, exist_ok=True)
            save_image_rgb(out, os.path.join(args.save_dir, os.path.splitext(name)[0] + "_sr.png"))

    keys = ["bicubic_psnr", "model_psnr", "bicubic_ssim", "model_ssim", "seconds"]
    mean = {k: float(np.mean([r[k] for r in rows])) for k in keys}
    print("-" * 90)
    print(f"MEAN  PSNR bicubic {mean['bicubic_psnr']:.3f} dB | model {mean['model_psnr']:.3f} dB "
          f"({mean['model_psnr']-mean['bicubic_psnr']:+.3f})")
    print(f"MEAN  SSIM bicubic {mean['bicubic_ssim']:.4f}    | model {mean['model_ssim']:.4f} "
          f"({mean['model_ssim']-mean['bicubic_ssim']:+.4f})")
    if args.csv:
        with open(args.csv, "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["image"] + keys)
            w.writeheader()
            w.writerows(rows)
            w.writerow({"image": "MEAN", **mean})
        print(f"Saved {args.csv}")


if __name__ == "__main__":
    main()
