"""
Prepare a satellite dataset for training: split a folder of high-resolution
images into train / val / test folders.

Works with any folder tree of images, e.g.

  UC Merced Land Use (21 classes x 100 images, 256x256 px, 0.3 m):
      UCMerced_LandUse/Images/<class>/*.tif
  WHU-RS19 (19 classes, 600x600 px):
      WHU-RS19/<class>/*.jpg
  DOTA (large aerial scenes, use --tile to cut them into 512 px tiles):
      DOTA/train/images/*.png

Usage (from the project root):
    python deep_learning/prepare_dataset.py --src path\\to\\UCMerced_LandUse\\Images --dst data
    python deep_learning/prepare_dataset.py --src path\\to\\DOTA\\images --dst data --tile 512

Result:
    data/train_hr/   (80%)
    data/val_hr/     (10%)
    data/test_hr/    (10%)
All images are saved as PNG (lossless) in RGB uint8.
"""
import argparse
import os
import random
import sys

try:
    from .dataset import list_images
    from .image_utils import load_image_rgb, save_image_rgb
except ImportError:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from dataset import list_images
    from image_utils import load_image_rgb, save_image_rgb


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--dst", default="data")
    ap.add_argument("--val", type=float, default=0.1)
    ap.add_argument("--test", type=float, default=0.1)
    ap.add_argument("--tile", type=int, default=0, help="cut images into tiles of this size (0 = keep whole)")
    ap.add_argument("--max-images", type=int, default=0, help="use at most N source images (0 = all)")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    files = list_images(args.src)
    if not files:
        sys.exit(f"No images found under {args.src}")
    random.Random(args.seed).shuffle(files)
    if args.max_images:
        files = files[: args.max_images]

    n = len(files)
    n_test = max(1, int(n * args.test))
    n_val = max(1, int(n * args.val))
    splits = {
        "test_hr": files[:n_test],
        "val_hr": files[n_test:n_test + n_val],
        "train_hr": files[n_test + n_val:],
    }
    for split, items in splits.items():
        out_dir = os.path.join(args.dst, split)
        os.makedirs(out_dir, exist_ok=True)
        count = 0
        for f in items:
            try:
                img, _ = load_image_rgb(f)
            except Exception as e:  # corrupt file etc.
                print(f"  skip {f}: {e}")
                continue
            # keep class name (parent folder) in the file name to avoid clashes
            base = f"{os.path.basename(os.path.dirname(f))}_{os.path.splitext(os.path.basename(f))[0]}"
            if args.tile:
                t = args.tile
                h, w = img.shape[:2]
                for y in range(0, h - t + 1, t):
                    for x in range(0, w - t + 1, t):
                        save_image_rgb(img[y:y + t, x:x + t], os.path.join(out_dir, f"{base}_{y}_{x}.png"))
                        count += 1
            else:
                save_image_rgb(img, os.path.join(out_dir, base + ".png"))
                count += 1
        print(f"{split}: {count} images -> {out_dir}")


if __name__ == "__main__":
    main()
