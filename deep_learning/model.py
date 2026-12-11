"""
Super-resolution model architectures (PyTorch).

Two genuine deep learning models are provided:

1. SRCNN  - Dong et al., "Image Super-Resolution Using Deep Convolutional
            Networks" (ECCV 2014 / TPAMI 2016). A 3-layer CNN
            (patch extraction 9x9 -> non-linear mapping 1x1 -> reconstruction 5x5).
            SRCNN works on an image that has first been bicubic-upsampled to the
            target size; the network then restores the missing high-frequency
            detail. We add an optional global residual connection (the network
            predicts the difference to the bicubic image, as popularised by VDSR),
            which makes training converge much faster. Set residual=False for the
            original formulation.

2. EDSR   - Lim et al., "Enhanced Deep Residual Networks for Single Image
            Super-Resolution" (CVPR-W 2017). Residual blocks without batch-norm,
            residual scaling, and sub-pixel (PixelShuffle) upsampling at the end,
            so the network runs on the small low-resolution image and learns the
            upsampling itself. Supports x2, x3 and x4.

Checkpoints are saved as a dict:
    {"model": "edsr"|"srcnn", "scale": int, "config": {...},
     "state_dict": ..., "meta": {...training information...}}
so that inference can rebuild the exact architecture that was trained.
"""
import math

import torch
import torch.nn as nn

# Mean RGB of the DIV2K training set; commonly used by EDSR for input normalisation.
DIV2K_RGB_MEAN = (0.4488, 0.4371, 0.4040)


class MeanShift(nn.Conv2d):
    """Fixed 1x1 conv that subtracts (sign=-1) or adds (sign=+1) the RGB mean."""

    def __init__(self, rgb_mean=DIV2K_RGB_MEAN, sign=-1):
        super().__init__(3, 3, kernel_size=1)
        self.weight.data = torch.eye(3).view(3, 3, 1, 1)
        self.bias.data = sign * torch.tensor(rgb_mean, dtype=torch.float32)
        for p in self.parameters():
            p.requires_grad = False


class SRCNN(nn.Module):
    """SRCNN 9-1-5. Input and output have the same (already upsampled) size."""

    def __init__(self, num_channels=3, f1=64, f2=32, residual=True):
        super().__init__()
        self.residual = residual
        self.conv1 = nn.Conv2d(num_channels, f1, kernel_size=9, padding=4)
        self.conv2 = nn.Conv2d(f1, f2, kernel_size=1, padding=0)
        self.conv3 = nn.Conv2d(f2, num_channels, kernel_size=5, padding=2)
        self.relu = nn.ReLU(inplace=True)
        self._init_weights()

    def _init_weights(self):
        for m in (self.conv1, self.conv2):
            nn.init.kaiming_normal_(m.weight, nonlinearity="relu")
            nn.init.zeros_(m.bias)
        nn.init.normal_(self.conv3.weight, std=1e-3)
        nn.init.zeros_(self.conv3.bias)

    def forward(self, x):
        out = self.relu(self.conv1(x))
        out = self.relu(self.conv2(out))
        out = self.conv3(out)
        return x + out if self.residual else out


class ResBlock(nn.Module):
    """EDSR residual block: conv-ReLU-conv, no batch norm, scaled residual."""

    def __init__(self, n_feats, res_scale=1.0):
        super().__init__()
        self.body = nn.Sequential(
            nn.Conv2d(n_feats, n_feats, 3, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(n_feats, n_feats, 3, padding=1),
        )
        self.res_scale = res_scale

    def forward(self, x):
        return x + self.body(x) * self.res_scale


class Upsampler(nn.Sequential):
    """Sub-pixel convolution upsampler (PixelShuffle)."""

    def __init__(self, scale, n_feats):
        layers = []
        if scale & (scale - 1) == 0:  # power of two: 2, 4, 8
            for _ in range(int(math.log2(scale))):
                layers += [nn.Conv2d(n_feats, 4 * n_feats, 3, padding=1), nn.PixelShuffle(2)]
        elif scale == 3:
            layers += [nn.Conv2d(n_feats, 9 * n_feats, 3, padding=1), nn.PixelShuffle(3)]
        else:
            raise ValueError(f"Unsupported scale factor: {scale}")
        super().__init__(*layers)


class EDSR(nn.Module):
    """EDSR. Input: LR image in [0,1]. Output: HR image, `scale` times larger."""

    def __init__(self, scale=2, n_resblocks=16, n_feats=64, res_scale=1.0, num_channels=3):
        super().__init__()
        self.scale = scale
        self.sub_mean = MeanShift(sign=-1)
        self.add_mean = MeanShift(sign=+1)
        self.head = nn.Conv2d(num_channels, n_feats, 3, padding=1)
        self.body = nn.Sequential(
            *[ResBlock(n_feats, res_scale) for _ in range(n_resblocks)],
            nn.Conv2d(n_feats, n_feats, 3, padding=1),
        )
        self.tail = nn.Sequential(
            Upsampler(scale, n_feats),
            nn.Conv2d(n_feats, num_channels, 3, padding=1),
        )

    def forward(self, x):
        x = self.sub_mean(x)
        x = self.head(x)
        x = x + self.body(x)  # global residual in feature space
        x = self.tail(x)
        return self.add_mean(x)


# --------------------------------------------------------------------------- #
# Factory helpers
# --------------------------------------------------------------------------- #
DEFAULT_CONFIGS = {
    # "baseline" EDSR from the paper is n_resblocks=16, n_feats=64 (~1.4M params).
    "edsr": {"n_resblocks": 16, "n_feats": 64, "res_scale": 1.0},
    "srcnn": {"f1": 64, "f2": 32, "residual": True},
}


def build_model(name, scale, config=None):
    """Create a model by name. `config` overrides DEFAULT_CONFIGS[name]."""
    name = name.lower()
    if name not in DEFAULT_CONFIGS:
        raise ValueError(f"Unknown model '{name}'. Choose from {list(DEFAULT_CONFIGS)}")
    cfg = dict(DEFAULT_CONFIGS[name])
    cfg.update(config or {})
    if name == "edsr":
        return EDSR(scale=scale, **cfg), cfg
    return SRCNN(**cfg), cfg


def model_upsamples_internally(name):
    """EDSR upsamples itself; SRCNN expects a bicubic-upsampled input."""
    return name.lower() == "edsr"


def count_parameters(model):
    return sum(p.numel() for p in model.parameters() if p.requires_grad)


if __name__ == "__main__":
    # Quick self-check: shapes and parameter counts.
    for name in ("srcnn", "edsr"):
        for s in (2, 4):
            m, cfg = build_model(name, s)
            x = torch.rand(1, 3, 24, 24)
            if not model_upsamples_internally(name):
                x = torch.nn.functional.interpolate(x, scale_factor=s, mode="bicubic", align_corners=False)
            y = m(x)
            print(f"{name} x{s}: in {tuple(x.shape)} -> out {tuple(y.shape)}, params={count_parameters(m):,}")
