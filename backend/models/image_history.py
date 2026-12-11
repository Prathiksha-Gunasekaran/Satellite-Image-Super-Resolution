"""Data access for the image_history table."""
import json

COLUMNS_UPDATABLE = {
    "preview_image", "preprocessed_image", "enhanced_image", "bicubic_image", "lr_input_image",
    "original_width", "original_height", "output_width", "output_height", "scale_factor",
    "model_name", "mode", "processing_time", "psnr", "ssim", "bicubic_psnr", "bicubic_ssim",
    "preprocessing_info", "status", "progress", "error_message", "processed_at",
}


def create(db, user_id, original_filename, stored_name, file_size, width, height, preview_image=None):
    cur = db.execute(
        "INSERT INTO image_history (user_id, original_filename, original_image, preview_image, file_size, "
        "original_width, original_height, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'uploaded')",
        (user_id, original_filename, stored_name, preview_image, file_size, width, height),
    )
    db.commit()
    return get(db, cur.lastrowid, user_id)


def get(db, record_id, user_id=None):
    if user_id is None:
        return db.execute("SELECT * FROM image_history WHERE id = ?", (record_id,)).fetchone()
    return db.execute("SELECT * FROM image_history WHERE id = ? AND user_id = ?", (record_id, user_id)).fetchone()


def update(db, record_id, **fields):
    bad = set(fields) - COLUMNS_UPDATABLE
    if bad:
        raise ValueError(f"Cannot update columns: {bad}")
    if not fields:
        return
    cols = ", ".join(f"{k} = ?" for k in fields)
    db.execute(f"UPDATE image_history SET {cols} WHERE id = ?", (*fields.values(), record_id))
    db.commit()


def list_for_user(db, user_id, status=None, search=None, limit=200):
    sql = "SELECT * FROM image_history WHERE user_id = ?"
    params = [user_id]
    if status:
        sql += " AND status = ?"
        params.append(status)
    if search:
        sql += " AND original_filename LIKE ?"
        params.append(f"%{search}%")
    sql += " ORDER BY created_at DESC, id DESC LIMIT ?"
    params.append(limit)
    return db.execute(sql, params).fetchall()


def delete(db, record_id, user_id):
    db.execute("DELETE FROM image_history WHERE id = ? AND user_id = ?", (record_id, user_id))
    db.commit()


def stats_for_user(db, user_id):
    row = db.execute(
        """SELECT
             COUNT(*)                                                    AS total_uploaded,
             SUM(CASE WHEN status IN ('completed','failed') THEN 1 ELSE 0 END) AS total_processed,
             SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END)       AS total_enhanced,
             SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END)          AS total_failed,
             SUM(CASE WHEN status IN ('queued','processing') THEN 1 ELSE 0 END) AS in_progress,
             AVG(CASE WHEN status = 'completed' THEN processing_time END) AS avg_processing_time,
             SUM(CASE WHEN status = 'completed' THEN output_width * output_height ELSE 0 END) AS output_pixels,
             AVG(CASE WHEN status = 'completed' AND psnr IS NOT NULL THEN psnr - bicubic_psnr END) AS avg_psnr_gain,
             COALESCE(SUM(file_size), 0)                                 AS total_bytes
           FROM image_history WHERE user_id = ?""",
        (user_id,),
    ).fetchone()
    stats = {k: row[k] for k in row.keys()}
    for k in ("total_processed", "total_enhanced", "total_failed", "in_progress", "output_pixels"):
        stats[k] = stats[k] or 0

    stats["by_scale"] = {
        f"x{r['scale_factor']}": r["n"] for r in db.execute(
            "SELECT scale_factor, COUNT(*) n FROM image_history WHERE user_id = ? AND status='completed' "
            "GROUP BY scale_factor", (user_id,))
    }
    stats["by_model"] = {
        (r["model_name"] or "").upper(): r["n"] for r in db.execute(
            "SELECT model_name, COUNT(*) n FROM image_history WHERE user_id = ? AND status='completed' "
            "GROUP BY model_name", (user_id,))
    }
    # uploads and completions per day for the last 7 days (dates in UTC)
    days = db.execute(
        """WITH RECURSIVE d(day) AS (SELECT date('now','-6 days') UNION ALL SELECT date(day,'+1 day') FROM d WHERE day < date('now'))
           SELECT d.day,
                  (SELECT COUNT(*) FROM image_history h WHERE h.user_id = ? AND date(h.created_at) = d.day) AS uploads,
                  (SELECT COUNT(*) FROM image_history h WHERE h.user_id = ? AND h.status='completed' AND date(h.processed_at) = d.day) AS enhanced
           FROM d ORDER BY d.day""",
        (user_id, user_id),
    ).fetchall()
    stats["daily"] = [{"day": r["day"], "uploads": r["uploads"], "enhanced": r["enhanced"]} for r in days]
    return stats


def to_dict(row):
    """Serialize a row for the API (file names are replaced by URLs in the route layer)."""
    d = {k: row[k] for k in row.keys()}
    if d.get("preprocessing_info"):
        try:
            d["preprocessing_info"] = json.loads(d["preprocessing_info"])
        except ValueError:
            pass
    return d
