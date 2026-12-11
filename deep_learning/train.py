"""
Train SRCNN or EDSR for satellite image super-resolution.

Examples (run from the project root, with the virtual environment active):

  # EDSR-baseline x2 on UC Merced (prepared with prepare_dataset.py)
  python deep_learning/train.py --model edsr --scale 2 ^
      --train-dir data/train_hr --val-dir data/val_hr --epochs 100

  # SRCNN x4, quick CPU run
  python deep_learning/train.py --model srcnn --scale 4 ^
      --train-dir data/train_hr --val-dir data/val_hr --epochs 20 --iters 200

  # Smaller/faster EDSR for CPU-only machines
  python deep_learning/train.py --model edsr --scale 4 --n-resblocks 8 --n-feats 32 ...

The best checkpoint (highest validation PSNR) is written to
deep_learning/weights/<model>_x<scale>.pth, which is exactly where the web
application looks for it.
"""
import argparse
import datetime as dt
import json
import os
import sys
import time

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader

try:
    from .dataset import SRTrainDataset, SRValDataset
    from .image_utils import bicubic_resize
    from .metrics import psnr
    from .model import build_model, count_parameters, model_upsamples_internally
except ImportError:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from dataset import SRTrainDataset, SRValDataset
    from image_utils import bicubic_resize
    from metrics import psnr
    from model import build_model, count_parameters, model_upsamples_internally

HERE = os.path.dirname(os.path.abspath(__file__))


@torch.no_grad()
def validate(model, name, scale, val_ds, device):
    """Mean PSNR (RGB, border=scale shaved) of model and of bicubic on full val images."""
    model.eval()
    m_scores, b_scores = [], []
    for lr, hr, _ in val_ds:
        h, w = hr.shape[:2]
        bic = bicubic_resize(lr, w, h)
        inp = bic if not model_upsamples_internally(name) else lr
        x = torch.from_numpy(inp.transpose(2, 0, 1).copy()).float().div(255).unsqueeze(0).to(device)
        y = model(x).clamp(0, 1).squeeze(0).mul(255).round().byte().cpu().numpy().transpose(1, 2, 0)
        m_scores.append(psnr(hr, y, border=scale))
        b_scores.append(psnr(hr, bic, border=scale))
    model.train()
    return float(np.mean(m_scores)), float(np.mean(b_scores))


def main():
    ap = argparse.ArgumentParser(description="Train SRCNN / EDSR super-resolution models")
    ap.add_argument("--model", choices=["edsr", "srcnn"], default="edsr")
    ap.add_argument("--scale", type=int, choices=[2, 3, 4], default=2)
    ap.add_argument("--train-dir", required=True, help="folder of HR training images")
    ap.add_argument("--val-dir", required=True, help="folder of HR validation images")
    ap.add_argument("--epochs", type=int, default=50)
    ap.add_argument("--iters", type=int, default=500, help="iterations (batches) per epoch")
    ap.add_argument("--batch-size", type=int, default=16)
    ap.add_argument("--patch", type=int, default=48, help="LR patch size")
    ap.add_argument("--lr", type=float, default=1e-4)
    ap.add_argument("--n-resblocks", type=int, default=None, help="EDSR only (default 16)")
    ap.add_argument("--n-feats", type=int, default=None, help="EDSR only (default 64)")
    ap.add_argument("--resume", default=None, help="checkpoint to fine-tune from")
    ap.add_argument("--out", default=None, help="output path (default weights/<model>_x<scale>.pth)")
    ap.add_argument("--time-limit", type=float, default=None, help="stop after N minutes")
    ap.add_argument("--workers", type=int, default=0)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--dataset-name", default=None, help="recorded in checkpoint metadata")
    args = ap.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Device: {device}")

    cfg = {}
    if args.model == "edsr":
        if args.n_resblocks:
            cfg["n_resblocks"] = args.n_resblocks
        if args.n_feats:
            cfg["n_feats"] = args.n_feats
    model, cfg = build_model(args.model, args.scale, cfg)
    if args.resume:
        ck = torch.load(args.resume, map_location="cpu", weights_only=False)
        model.load_state_dict(ck["state_dict"])
        print(f"Resumed from {args.resume}")
    model.to(device)
    print(f"{args.model.upper()} x{args.scale} config={cfg} params={count_parameters(model):,}")

    train_ds = SRTrainDataset(args.train_dir, args.scale, lr_patch=args.patch,
                              upsample_input=not model_upsamples_internally(args.model))
    val_ds = SRValDataset(args.val_dir, args.scale)
    loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True,
                        num_workers=args.workers, drop_last=True)
    print(f"Train images: {len(train_ds.pairs)}, val images: {len(val_ds)}")

    # L1 loss as in EDSR (sharper results than MSE); SRCNN paper used MSE.
    criterion = nn.L1Loss() if args.model == "edsr" else nn.MSELoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=args.lr, betas=(0.9, 0.999))
    scheduler = torch.optim.lr_scheduler.StepLR(optimizer, step_size=max(1, args.epochs // 2), gamma=0.5)

    out_path = args.out or os.path.join(HERE, "weights", f"{args.model}_x{args.scale}.pth")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    best, history = -1.0, []
    t_start = time.time()
    it = iter(loader)

    for epoch in range(1, args.epochs + 1):
        model.train()
        losses = []
        for _ in range(args.iters):
            try:
                lr_b, hr_b = next(it)
            except StopIteration:
                it = iter(loader)
                lr_b, hr_b = next(it)
            lr_b, hr_b = lr_b.to(device), hr_b.to(device)
            loss = criterion(model(lr_b), hr_b)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            losses.append(loss.item())
        scheduler.step()

        val_psnr, bic_psnr = validate(model, args.model, args.scale, val_ds, device)
        elapsed = (time.time() - t_start) / 60
        history.append({"epoch": epoch, "loss": float(np.mean(losses)), "val_psnr": val_psnr, "bicubic_psnr": bic_psnr})
        flag = ""
        if val_psnr > best:
            best = val_psnr
            flag = "  * saved"
            torch.save({
                "model": args.model,
                "scale": args.scale,
                "config": cfg,
                "state_dict": model.state_dict(),
                "meta": {
                    "trained_on": args.dataset_name or os.path.abspath(args.train_dir),
                    "train_images": len(train_ds.pairs),
                    "val_images": len(val_ds),
                    "epochs_completed": epoch,
                    "iters_per_epoch": args.iters,
                    "batch_size": args.batch_size,
                    "lr_patch": args.patch,
                    "val_psnr": round(val_psnr, 3),
                    "val_bicubic_psnr": round(bic_psnr, 3),
                    "device": str(device),
                    "training_minutes": round(elapsed, 1),
                    "date": dt.datetime.now().isoformat(timespec="seconds"),
                },
            }, out_path)
        print(f"Epoch {epoch:3d}/{args.epochs} loss={np.mean(losses):.5f} "
              f"val PSNR={val_psnr:.3f} dB (bicubic {bic_psnr:.3f}, gain {val_psnr-bic_psnr:+.3f}) "
              f"[{elapsed:.1f} min]{flag}", flush=True)
        if args.time_limit and elapsed >= args.time_limit:
            print(f"Time limit of {args.time_limit} min reached.")
            break

    log_path = os.path.splitext(out_path)[0] + "_history.json"
    with open(log_path, "w") as f:
        json.dump(history, f, indent=2)
    print(f"Best val PSNR {best:.3f} dB. Weights: {out_path}  Log: {log_path}")


if __name__ == "__main__":
    main()
