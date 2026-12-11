"""
Datasets for training / validating super-resolution models.

Training pairs are generated on the fly from high-resolution (HR) images:
    HR image --(bicubic downscale by `scale`)--> LR image
The model learns LR -> HR. This is the standard "bicubic degradation" protocol
used by SRCNN, EDSR and most SR benchmarks.

Point `hr_dir` at a folder of HR satellite images, e.g. the UC Merced
Land Use images (256x256, 0.3 m/pixel), WHU-RS19 (600x600) or DOTA crops.
See prepare_dataset.py and README.md for how to build these folders.
"""
import os
import random

import numpy as np
import torch
from torch.utils.data import Dataset

try:
    from .image_utils import bicubic_resize, load_image_rgb, modcrop
except ImportError:  # executed as a script from inside deep_learning/
    from image_utils import bicubic_resize, load_image_rgb, modcrop

IMG_EXTENSIONS = (".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp")


def list_images(folder):
    files = []
    for root, _, names in os.walk(folder):
        for n in names:
            if n.lower().endswith(IMG_EXTENSIONS):
                files.append(os.path.join(root, n))
    return sorted(files)


def to_tensor(arr):
    """uint8 HWC -> float CHW in [0,1]"""
    return torch.from_numpy(np.ascontiguousarray(arr.transpose(2, 0, 1))).float() / 255.0


def to_uint8(tensor):
    """float CHW [0,1] -> uint8 HWC"""
    arr = tensor.detach().clamp(0, 1).mul(255).round().byte().cpu().numpy()
    return arr.transpose(1, 2, 0)


class SRTrainDataset(Dataset):
    """
    Random HR/LR patch pairs with flip/rotation augmentation.

    For EDSR (upsample_input=False): returns (LR patch, HR patch), LR is scale x smaller.
    For SRCNN (upsample_input=True):  returns (bicubic-upsampled LR patch, HR patch), same size.
    """

    def __init__(self, hr_dir, scale, lr_patch=48, upsample_input=False, augment=True, repeat=20):
        self.files = list_images(hr_dir)
        if not self.files:
            raise FileNotFoundError(f"No images found in {hr_dir}")
        self.scale = scale
        self.lr_patch = lr_patch
        self.upsample_input = upsample_input
        self.augment = augment
        self.repeat = repeat
        # Pre-compute HR/LR pairs once (fast; datasets used here fit in memory).
        self.pairs = []
        for f in self.files:
            hr, _ = load_image_rgb(f)
            hr = modcrop(hr, scale)
            h, w = hr.shape[:2]
            if h < lr_patch * scale or w < lr_patch * scale:
                continue  # image too small for a patch
            lr = bicubic_resize(hr, w // scale, h // scale)
            self.pairs.append((hr, lr))
        if not self.pairs:
            raise ValueError("All images are smaller than the requested patch size.")

    def __len__(self):
        return len(self.pairs) * self.repeat

    def __getitem__(self, idx):
        hr, lr = self.pairs[idx % len(self.pairs)]
        s, p = self.scale, self.lr_patch
        lh, lw = lr.shape[:2]
        y, x = random.randint(0, lh - p), random.randint(0, lw - p)
        lr_p = lr[y:y + p, x:x + p]
        hr_p = hr[y * s:(y + p) * s, x * s:(x + p) * s]

        if self.augment:
            if random.random() < 0.5:
                lr_p, hr_p = lr_p[:, ::-1], hr_p[:, ::-1]
            if random.random() < 0.5:
                lr_p, hr_p = lr_p[::-1, :], hr_p[::-1, :]
            k = random.randint(0, 3)  # satellite images have no "up": all rotations valid
            lr_p, hr_p = np.rot90(lr_p, k), np.rot90(hr_p, k)

        if self.upsample_input:
            lr_p = bicubic_resize(np.ascontiguousarray(lr_p), p * s, p * s)
        return to_tensor(lr_p), to_tensor(hr_p)


class SRValDataset(Dataset):
    """Full-image validation pairs: returns (LR, HR, file_name)."""

    def __init__(self, hr_dir, scale, max_images=None):
        self.files = list_images(hr_dir)[:max_images] if max_images else list_images(hr_dir)
        if not self.files:
            raise FileNotFoundError(f"No images found in {hr_dir}")
        self.scale = scale

    def __len__(self):
        return len(self.files)

    def __getitem__(self, idx):
        hr, _ = load_image_rgb(self.files[idx])
        hr = modcrop(hr, self.scale)
        h, w = hr.shape[:2]
        lr = bicubic_resize(hr, w // self.scale, h // self.scale)
        return lr, hr, os.path.basename(self.files[idx])
