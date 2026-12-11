"""Turn database rows into API JSON with image URLs."""
from models.image_history import to_dict

IMAGE_KINDS = {
    # kind -> (column, folder key)
    "original": ("original_image", "UPLOAD_FOLDER"),
    "preview": ("preview_image", "UPLOAD_FOLDER"),
    "preprocessed": ("preprocessed_image", "OUTPUT_FOLDER"),
    "enhanced": ("enhanced_image", "OUTPUT_FOLDER"),
    "bicubic": ("bicubic_image", "OUTPUT_FOLDER"),
    "lr_input": ("lr_input_image", "OUTPUT_FOLDER"),
}


def serialize_record(row):
    d = to_dict(row)
    rid = d["id"]
    urls = {}
    for kind, (col, _) in IMAGE_KINDS.items():
        if d.get(col):
            urls[kind] = f"/api/images/{rid}/{kind}"
    # what the browser should show for "the original": PNG preview for TIFFs
    urls["display_original"] = urls.get("preview") or urls.get("original")
    d["urls"] = urls
    # do not leak internal storage names
    for col, _ in IMAGE_KINDS.values():
        d.pop(col, None)
    d.pop("user_id", None)
    return d
