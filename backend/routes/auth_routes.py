"""POST /api/register, POST /api/login, POST /api/logout, GET /api/me"""
import sqlite3

from flask import Blueprint, current_app, g, request

from database import get_db
from models import user as user_model
from utils.auth import login_required
from utils.responses import error, ok
from utils.validators import validate_email, validate_password, validate_username

auth_bp = Blueprint("auth", __name__, url_prefix="/api")


def _json():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


@auth_bp.post("/register")
def register():
    data = _json()
    if data is None:
        return error("Request body must be JSON.", 400)
    username = (data.get("username") or "").strip()
    email = (data.get("email") or "").strip()
    password = data.get("password") or ""
    confirm = data.get("confirm_password")

    errors = {}
    for field, msg in (("username", validate_username(username)),
                       ("email", validate_email(email)),
                       ("password", validate_password(password))):
        if msg:
            errors[field] = msg
    if confirm is not None and confirm != password:
        errors["confirm_password"] = "Passwords do not match."
    if errors:
        return error("Please correct the highlighted fields.", 422, fields=errors)

    db = get_db()
    if user_model.find_by_username(db, username):
        return error("That username is already taken.", 409, fields={"username": "Username already taken."})
    if user_model.find_by_email(db, email):
        return error("An account with this email already exists.", 409, fields={"email": "Email already registered."})
    try:
        user = user_model.create_user(db, username, email, password)
    except sqlite3.IntegrityError:
        return error("Username or email already registered.", 409)
    token, expires = user_model.create_session(db, user["id"], current_app.config["TOKEN_EXPIRY_HOURS"])
    return ok({"token": token, "expires_at": expires.isoformat() + "Z", "user": user_model.public_user(user)},
              201, "Account created successfully.")


@auth_bp.post("/login")
def login():
    data = _json()
    if data is None:
        return error("Request body must be JSON.", 400)
    identifier = (data.get("email") or data.get("username") or "").strip()
    password = data.get("password") or ""
    if not identifier or not password:
        return error("Email/username and password are required.", 400)
    db = get_db()
    user = user_model.find_by_login(db, identifier)
    if user is None or not user_model.verify_password(user, password):
        return error("Invalid email/username or password.", 401)
    token, expires = user_model.create_session(db, user["id"], current_app.config["TOKEN_EXPIRY_HOURS"])
    return ok({"token": token, "expires_at": expires.isoformat() + "Z", "user": user_model.public_user(user)},
              message="Logged in successfully.")


@auth_bp.post("/logout")
@login_required
def logout():
    user_model.delete_session(get_db(), g.token)
    return ok(message="Logged out.")


@auth_bp.get("/me")
@login_required
def me():
    return ok({"user": user_model.public_user(g.user)})
