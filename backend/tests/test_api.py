"""
API integration tests. Run from the backend folder:

    python -m pytest tests -v

Uses a temporary database/folders and a tiny, randomly initialised EDSR
checkpoint (created only for the test) so the full upload -> preprocess ->
super-resolution -> download -> delete flow is exercised without needing
trained weights.
"""
import io
import os
import sys
import time

import numpy as np
import pytest
import torch
from PIL import Image

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND)
sys.path.insert(0, os.path.dirname(BACKEND))

from app import create_app  # noqa: E402
from deep_learning.model import build_model  # noqa: E402

PASSWORD = "Secure123"


@pytest.fixture()
def app(tmp_path):
    weights = tmp_path / "weights"
    weights.mkdir()
    model, cfg = build_model("edsr", 2, {"n_resblocks": 2, "n_feats": 8})
    torch.save({"model": "edsr", "scale": 2, "config": cfg, "state_dict": model.state_dict(),
                "meta": {"trained_on": "TEST ONLY - random weights"}}, weights / "edsr_x2.pth")
    application = create_app({
        "TESTING": True,
        "DATABASE_PATH": str(tmp_path / "test.db"),
        "UPLOAD_FOLDER": str(tmp_path / "uploads"),
        "OUTPUT_FOLDER": str(tmp_path / "outputs"),
        "WEIGHTS_DIR": str(weights),
        "TILE_SIZE": 32,  # force tiled inference on small test images
    })
    yield application


@pytest.fixture()
def client(app):
    return app.test_client()


def register(client, username="alice", email="alice@example.com", password=PASSWORD):
    return client.post("/api/register", json={"username": username, "email": email,
                                              "password": password, "confirm_password": password})


def auth_header(client):
    r = register(client)
    assert r.status_code == 201, r.get_json()
    return {"Authorization": f"Bearer {r.get_json()['token']}"}


def png_bytes(w=48, h=40, mode="RGB", fmt="PNG", dtype=np.uint8):
    rng = np.random.default_rng(0)
    if dtype == np.uint16:
        arr = rng.integers(0, 4000, (h, w), dtype=np.uint16)
        img = Image.fromarray(arr)
    else:
        arr = rng.integers(0, 255, (h, w, 3), dtype=np.uint8)
        img = Image.fromarray(arr).convert(mode)
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    buf.seek(0)
    return buf


def upload(client, headers, name="scene.png", **kw):
    return client.post("/api/upload", headers=headers,
                       data={"image": (png_bytes(**kw), name)}, content_type="multipart/form-data")


def wait_done(client, headers, rid, timeout=60):
    t0 = time.time()
    while time.time() - t0 < timeout:
        rec = client.get(f"/api/results/{rid}", headers=headers).get_json()["record"]
        if rec["status"] in ("completed", "failed"):
            return rec
        time.sleep(0.2)
    raise AssertionError("processing timed out")


# ------------------------------------------------------------------ auth
def test_register_validation(client):
    r = client.post("/api/register", json={"username": "a", "email": "bad", "password": "short"})
    assert r.status_code == 422
    fields = r.get_json()["fields"]
    assert {"username", "email", "password"} <= set(fields)


def test_register_login_logout(client):
    assert register(client).status_code == 201
    assert register(client).status_code == 409  # duplicate
    assert client.post("/api/login", json={"email": "alice@example.com", "password": "Wrong123"}).status_code == 401
    r = client.post("/api/login", json={"email": "alice", "password": PASSWORD})  # username works too
    assert r.status_code == 200
    h = {"Authorization": f"Bearer {r.get_json()['token']}"}
    assert client.get("/api/me", headers=h).status_code == 200
    assert client.post("/api/logout", headers=h).status_code == 200
    assert client.get("/api/me", headers=h).status_code == 401  # token revoked


def test_password_is_hashed(app, client):
    register(client)
    import sqlite3
    conn = sqlite3.connect(app.config["DATABASE_PATH"])
    stored = conn.execute("SELECT password FROM users").fetchone()[0]
    conn.close()
    assert stored != PASSWORD and len(stored) > 50


def test_requires_auth(client):
    for url in ("/api/dashboard", "/api/history", "/api/results"):
        assert client.get(url).status_code == 401


# ------------------------------------------------------------------ upload
def test_upload_validation(client):
    h = auth_header(client)
    r = client.post("/api/upload", headers=h, data={"image": (io.BytesIO(b"hello"), "notes.txt")},
                    content_type="multipart/form-data")
    assert r.status_code == 415
    r = client.post("/api/upload", headers=h, data={"image": (io.BytesIO(b"not an image"), "fake.png")},
                    content_type="multipart/form-data")
    assert r.status_code == 422
    assert upload(client, h, w=8, h=8).status_code == 422  # too small


def test_upload_tiff_16bit_and_preprocess(client):
    h = auth_header(client)
    r = upload(client, h, name="band.tif", fmt="TIFF", dtype=np.uint16)
    assert r.status_code == 201, r.get_json()
    rec = r.get_json()["record"]
    assert rec["original_width"] == 48 and "preview" in rec["urls"]
    r = client.post("/api/preprocess", headers=h, json={"image_id": rec["id"]})
    assert r.status_code == 200
    info = r.get_json()["preprocessing"]
    assert info["source_dtype"] == "uint16" and any("RGB" in c for c in info["conversion"])
    assert client.get(r.get_json()["record"]["urls"]["preprocessed"], headers=h).status_code == 200


# ------------------------------------------------------------------ processing
def test_full_pipeline(client):
    h = auth_header(client)
    rid = upload(client, h).get_json()["record"]["id"]
    # missing weights for x4 -> clear 503
    r = client.post("/api/super-resolution", headers=h, json={"image_id": rid, "scale": 4, "model": "edsr"})
    assert r.status_code == 503 and r.get_json()["code"] == "weights_missing"
    # bad parameters
    assert client.post("/api/super-resolution", headers=h, json={"image_id": rid, "scale": 3}).status_code == 400
    assert client.post("/api/super-resolution", headers=h, json={"image_id": 999, "scale": 2}).status_code == 404

    r = client.post("/api/super-resolution", headers=h, json={"image_id": rid, "scale": 2, "model": "edsr"})
    assert r.status_code == 202
    rec = wait_done(client, h, rid)
    assert rec["status"] == "completed", rec
    assert (rec["output_width"], rec["output_height"]) == (96, 80)
    assert rec["processing_time"] > 0 and rec["psnr"] is None

    d = client.get(f"/api/download/{rid}", headers=h)
    assert d.status_code == 200 and "attachment" in d.headers["Content-Disposition"]
    assert Image.open(io.BytesIO(d.data)).size == (96, 80)
    # token in query string works for <img> tags
    token = h["Authorization"].split()[1]
    assert client.get(f"/api/images/{rid}/bicubic?token={token}").status_code == 200

    # benchmark mode gives PSNR/SSIM
    r = client.post("/api/super-resolution", headers=h,
                    json={"image_id": rid, "scale": 2, "model": "edsr", "mode": "benchmark"})
    assert r.status_code == 202
    rec = wait_done(client, h, rid)
    assert rec["status"] == "completed" and rec["psnr"] is not None and rec["bicubic_ssim"] is not None
    assert (rec["output_width"], rec["output_height"]) == (48, 40)

    dash = client.get("/api/dashboard", headers=h).get_json()
    assert dash["stats"]["total_uploaded"] == 1 and dash["stats"]["total_enhanced"] == 1
    assert len(client.get("/api/results", headers=h).get_json()["results"]) == 1

    # delete
    assert client.delete(f"/api/history/{rid}", headers=h).status_code == 200
    assert client.get(f"/api/results/{rid}", headers=h).status_code == 404
    assert client.get("/api/history", headers=h).get_json()["history"] == []


def test_users_cannot_see_each_other(client):
    h1 = auth_header(client)
    rid = upload(client, h1).get_json()["record"]["id"]
    r = register(client, "bob", "bob@example.com")
    h2 = {"Authorization": f"Bearer {r.get_json()['token']}"}
    assert client.get(f"/api/results/{rid}", headers=h2).status_code == 404
    assert client.delete(f"/api/history/{rid}", headers=h2).status_code == 404
