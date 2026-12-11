-- SQLite schema for the Satellite Super Resolution application.
-- Executed automatically on server start (CREATE ... IF NOT EXISTS) and by init_db.py.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    username    TEXT    NOT NULL UNIQUE,
    email       TEXT    NOT NULL UNIQUE,
    password    TEXT    NOT NULL,              -- salted hash (werkzeug scrypt/pbkdf2), never plain text
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Login sessions for token-based authentication. Only a SHA-256 hash of the
-- token is stored, so a leaked database does not leak usable tokens.
CREATE TABLE IF NOT EXISTS sessions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  TEXT    NOT NULL UNIQUE,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    expires_at  TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS image_history (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id             INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    original_filename   TEXT    NOT NULL,      -- name of the file the user uploaded
    original_image      TEXT    NOT NULL,      -- stored file name in uploads/
    preview_image       TEXT,                  -- browser-viewable PNG (for TIFF uploads)
    preprocessed_image  TEXT,                  -- 8-bit RGB PNG fed to the model
    enhanced_image      TEXT,                  -- super-resolved PNG in outputs/
    bicubic_image       TEXT,                  -- bicubic baseline at the same size (for comparison)
    lr_input_image      TEXT,                  -- benchmark mode: the downscaled input
    file_size           INTEGER,
    original_width      INTEGER,
    original_height     INTEGER,
    output_width        INTEGER,
    output_height       INTEGER,
    scale_factor        INTEGER,
    model_name          TEXT,
    mode                TEXT,                  -- 'enhance' or 'benchmark'
    processing_time     REAL,                  -- seconds spent in the neural network
    psnr                REAL,
    ssim                REAL,
    bicubic_psnr        REAL,
    bicubic_ssim        REAL,
    preprocessing_info  TEXT,                  -- JSON
    status              TEXT    NOT NULL DEFAULT 'uploaded',
                        -- uploaded | preprocessed | queued | processing | completed | failed
    progress            REAL    NOT NULL DEFAULT 0,
    error_message       TEXT,
    created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
    processed_at        TEXT
);

CREATE INDEX IF NOT EXISTS idx_history_user ON image_history(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
