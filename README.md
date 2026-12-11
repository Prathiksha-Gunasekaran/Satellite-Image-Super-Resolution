# OrbitSR — Deep Learning Based Super Resolution Mapping (SRM) from Medium Resolution Satellite Imageries

A complete web application: **React** frontend, **Flask** REST backend, **SQLite** database and **PyTorch** super-resolution models (**EDSR** and **SRCNN**). Users register, upload a satellite image (PNG / JPG / TIFF), preprocess it, enhance it 2x or 4x with a CNN, compare before/after with a slider and zoom, view PSNR/SSIM, and download or delete results.

```
Satellite_Super_Resolution_Project/
├── frontend/          React + Vite + Bootstrap + Axios + React Router
├── backend/           Flask API, SQLite, services, tests
├── deep_learning/     model.py, train.py, inference.py, dataset.py, evaluate.py, weights/
├── sample_images/     3 small test images
└── README.md
```

---

## IMPORTANT: about the model weights (please read)

* **No pretrained satellite weights are bundled**, and none are invented. The model code is a genuine SRCNN / EDSR implementation.
* So the app runs out of the box, the ZIP includes **tiny DEMO weights** (`deep_learning/weights/*.pth`). They were trained for only a few minutes on CPU, on **12 ordinary photographs from the scikit-image sample set (NOT satellite imagery)**. They prove the pipeline works end to end, and give only a small gain over bicubic (under +1 dB PSNR, measured on sample images that were part of that tiny training set, so it is not a fair test). **Do not expect good satellite results from them.**
* Each checkpoint records what it was trained on; the Dashboard shows its validation PSNR.
* For real results, train on a satellite dataset (section 9). Your trained files overwrite the demo ones with the same names.
* If a weights file is missing, the app does not crash: the Upload page shows a warning and the API returns a clear `503 weights_missing` error.

---

## 1. What to install (Windows)

1. **Python 3.10, 3.11 or 3.12** (64-bit) from https://www.python.org/downloads/ . During setup, **tick "Add python.exe to PATH"**. Check: open a terminal and run `python --version`.
2. **Node.js 20 LTS or newer** from https://nodejs.org . Check: `node --version` and `npm --version`.
3. **VS Code** (you already have it). You will use its built-in terminal: menu **Terminal > New Terminal**. Use **Command Prompt** or **PowerShell**.

No GPU is needed. Everything runs on the CPU; an NVIDIA GPU is used automatically if PyTorch can see one.

## 2. Open the project

Unzip `Satellite_Super_Resolution_Project.zip`, then in VS Code choose **File > Open Folder** and select the unzipped `Satellite_Super_Resolution_Project` folder.

You will need **two terminals** (one for the backend, one for the frontend). Use the **+** button in the terminal panel to open a second one.

## 3. Backend setup (Terminal 1)

```bat
cd backend
python -m venv venv
```
Creates a private Python environment in `backend\venv`.

```bat
venv\Scripts\activate
```
Activates it. You will see `(venv)` at the start of the line. (PowerShell error about scripts being disabled? Run `Set-ExecutionPolicy -Scope Process Bypass` once, then try again.)

```bat
python -m pip install --upgrade pip
pip install -r requirements.txt
```
Installs Flask, PyTorch, OpenCV, etc. PyTorch is large (a few hundred MB), so this takes a few minutes.

```bat
python init_db.py
```
Creates the SQLite database (`backend/database/satellite_sr.db`) and prints the table names: `users, sessions, image_history`. (The server also does this automatically on start.)

```bat
python app.py
```
Starts the API at **http://127.0.0.1:5000**. The banner lists which models are available. Leave this terminal open.

Optional: run the automated API tests with `python -m pytest tests -v`.

## 4. Frontend setup (Terminal 2)

```bat
cd frontend
npm install
```
Downloads the frontend libraries into `frontend\node_modules` (1-2 minutes).

```bat
npm run dev
```
Starts the website at **http://localhost:5173**. Open that address in Chrome or Edge.

## 5. Using the app

1. Click **Register**, create an account (password: 8+ chars, upper, lower, number).
2. **Upload & Enhance**: drag in an image, press **Upload to server**, then **Run preprocessing**.
3. Choose **EDSR** or **SRCNN**, scale **x2** or **x4**, and a mode, then **Start super resolution** (a progress bar shows tile progress):
   * **Enhance**: upscales your image. There is no ground truth, so **no PSNR/SSIM is shown** (they would be meaningless).
   * **Benchmark**: treats your image as ground truth, downscales it, reconstructs it with the network and reports real **PSNR/SSIM versus bicubic**.
4. **Results** page: slider / side-by-side comparison, zoom (buttons or Ctrl + wheel), dimensions, time, downloads.
5. **History**: filter, view, download, re-process, delete.

Localhost URLs: website `http://localhost:5173`, API health check `http://127.0.0.1:5000/api/health`.

## 6. REST API

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/register` | create account, returns token |
| POST | `/api/login` | login with email or username |
| POST | `/api/logout` | revoke token |
| GET | `/api/dashboard` | real per-user statistics and recent activity |
| POST | `/api/upload` | multipart field `image` |
| POST | `/api/preprocess` | `{image_id}` |
| POST | `/api/super-resolution` | `{image_id, scale: 2or4, model: edsr/srcnn, mode: enhance/benchmark}` (runs in background, poll `/api/results/<id>`) |
| GET | `/api/results`, `/api/results/<id>` | completed results / one record |
| GET | `/api/history` | all records (`?status=&search=`) |
| GET | `/api/download/<id>?type=enhanced\|bicubic\|original\|preprocessed\|lr_input` | download |
| DELETE | `/api/history/<id>` | delete record and files |

Auth: `Authorization: Bearer <token>`. Passwords are salted-hashed (Werkzeug); only a SHA-256 hash of each token is stored. Users can only access their own records.

## 7. Database (SQLite)

`users(id, username, email, password, created_at)`, `sessions(...)` for tokens, and `image_history(id, user_id, original_image, enhanced_image, original_width/height, output_width/height, scale_factor, processing_time, status, created_at, ...)` plus extra columns (model, mode, PSNR/SSIM, progress, error). See `backend/database/schema.sql`.

## 8. How the deep learning works

* **EDSR** (Lim et al., 2017): residual blocks without batch norm, PixelShuffle upsampling; L1 loss. Default 16 blocks x 64 features.
* **SRCNN** (Dong et al., 2014): 9-1-5 conv network on a bicubic-upsampled input, with a global residual connection; MSE loss.
* **Preprocessing**: any bit depth / band count is converted to 8-bit RGB (2-98% percentile stretch for 16-bit), then normalised `pixel/255`.
* **Inference** is tiled with feathered blending so large images fit in RAM on CPU. Output is limited to 16 MP (`MAX_OUTPUT_PIXELS`).
* Weights are named `deep_learning/weights/<model>_x<scale>.pth`.

## 9. Training on real satellite data (recommended)

Datasets (download from their official pages, check each licence): **UC Merced Land Use** (256x256, 21 classes), **WHU-RS19** (600x600), **DOTA** (large scenes, tile them).

With the venv active, from the **project root**:

```bat
python deep_learning\prepare_dataset.py --src C:\data\UCMerced_LandUse\Images --dst data
```
Splits into `data\train_hr`, `data\val_hr`, `data\test_hr` (80/10/10). For DOTA add `--tile 512`.

```bat
python deep_learning\train.py --model edsr --scale 2 --train-dir data\train_hr --val-dir data\val_hr --epochs 100 --dataset-name "UC Merced"
python deep_learning\train.py --model edsr --scale 4 --train-dir data\train_hr --val-dir data\val_hr --epochs 100 --dataset-name "UC Merced"
python deep_learning\train.py --model srcnn --scale 2 --train-dir data\train_hr --val-dir data\val_hr --epochs 50 --dataset-name "UC Merced"
python deep_learning\train.py --model srcnn --scale 4 --train-dir data\train_hr --val-dir data\val_hr --epochs 50 --dataset-name "UC Merced"
```
On a CPU-only PC use a smaller EDSR to save time: add `--n-resblocks 8 --n-feats 32`, and `--time-limit 60` (minutes). The best checkpoint (highest validation PSNR) is saved automatically to `deep_learning\weights\`. Restart the backend afterwards (or just run a new job; changed weights are reloaded).

Evaluate (PSNR/SSIM, model vs bicubic) and run inference from the command line:

```bat
python deep_learning\evaluate.py --weights deep_learning\weights\edsr_x2.pth --test-dir data\test_hr --csv results.csv
python deep_learning\inference.py --input sample_images\rocket_nasa.jpg --weights deep_learning\weights\edsr_x2.pth --output out.png
```

## 10. Troubleshooting

| Problem | Fix |
|---|---|
| `python` not recognised | Reinstall Python and tick "Add to PATH"; reopen the terminal |
| PowerShell blocks `activate` | `Set-ExecutionPolicy -Scope Process Bypass`, or use Command Prompt |
| `pip install torch` fails / is slow | Check internet; use Python 3.10-3.12 (not 3.13+ if no wheel is found); try `pip install torch --index-url https://download.pytorch.org/whl/cpu` |
| Website says "Cannot reach the server" | Backend (Terminal 1) must be running on port 5000 |
| Port 5000 or 5173 already in use | Close the other program, or set `PORT=5001` in `backend\.env` and change the proxy target in `frontend\vite.config.js` |
| "weights not installed" message | Train that model/scale (section 9) or choose another option |
| Processing is slow | Normal on CPU; use x2, smaller images, or SRCNN |
| "Not enough memory" | Use a smaller image; lower `SR_TILE_SIZE` in `backend\.env` |
| `npm install` errors | Use Node 20+; delete `node_modules` and run again |
| Reset everything | Stop the server, delete `backend\database\satellite_sr.db`, and the contents of `backend\uploads` and `backend\outputs` |

Settings (optional): copy `backend\.env.example` to `backend\.env`.

## 11. Limitations (honest notes)

* Demo weights are not satellite-trained (see top). Quality depends on training data and time.
* Super-resolution invents *plausible* detail learned from training data; it does not recover real measurements. Do not use outputs for critical decisions without validation.
* Output geo-referencing (GeoTIFF metadata) is not preserved; outputs are plain PNG.
* Jobs run one at a time in a background thread; the dev server is meant for local use.
* Sample images are scikit-image's public test photos (rocket, astronaut), not satellite scenes; the `.tif` is a synthetic 16-bit 4-band file made from the rocket photo to test format handling.
