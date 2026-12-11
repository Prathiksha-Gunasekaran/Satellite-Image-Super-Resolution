"""
Image quality metrics: PSNR and SSIM.

Both operate on uint8 RGB (or grayscale) numpy arrays of identical shape.
SSIM follows Wang et al. (2004) with an 11x11 Gaussian window (sigma=1.5),
computed per channel and averaged. Only OpenCV and NumPy are required.

PSNR/SSIM are only meaningful when a true high-resolution reference exists.
In this project that is the "benchmark" mode: the uploaded image is treated
as ground truth, it is downscaled by the scale factor, super-resolved back,
and compared against the original.
"""
import cv2
import numpy as np


def _shave(img, border):
    if border <= 0:
        return img
    return img[border:-border, border:-border, ...]


def psnr(reference, test, border=0, max_val=255.0):
    ref = _shave(reference.astype(np.float64), border)
    tst = _shave(test.astype(np.float64), border)
    if ref.shape != tst.shape:
        raise ValueError(f"Shape mismatch: {ref.shape} vs {tst.shape}")
    mse = np.mean((ref - tst) ** 2)
    if mse == 0:
        return float("inf")
    return float(10.0 * np.log10((max_val ** 2) / mse))


def _ssim_channel(a, b):
    c1 = (0.01 * 255) ** 2
    c2 = (0.03 * 255) ** 2
    a = a.astype(np.float64)
    b = b.astype(np.float64)
    blur = lambda x: cv2.GaussianBlur(x, (11, 11), 1.5)  # noqa: E731
    mu_a, mu_b = blur(a), blur(b)
    mu_a2, mu_b2, mu_ab = mu_a * mu_a, mu_b * mu_b, mu_a * mu_b
    sigma_a2 = blur(a * a) - mu_a2
    sigma_b2 = blur(b * b) - mu_b2
    sigma_ab = blur(a * b) - mu_ab
    ssim_map = ((2 * mu_ab + c1) * (2 * sigma_ab + c2)) / ((mu_a2 + mu_b2 + c1) * (sigma_a2 + sigma_b2 + c2))
    # ignore the 5-pixel border where the Gaussian window is incomplete
    return float(ssim_map[5:-5, 5:-5].mean())


def ssim(reference, test, border=0):
    ref = _shave(reference, border)
    tst = _shave(test, border)
    if ref.shape != tst.shape:
        raise ValueError(f"Shape mismatch: {ref.shape} vs {tst.shape}")
    if ref.ndim == 2:
        return _ssim_channel(ref, tst)
    return float(np.mean([_ssim_channel(ref[..., c], tst[..., c]) for c in range(ref.shape[2])]))
