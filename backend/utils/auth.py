"""Token authentication decorator."""
from functools import wraps

from flask import g, request

from database import get_db
from models import user as user_model
from utils.responses import error


def get_request_token():
    """Token from 'Authorization: Bearer <token>' or a ?token= query parameter.
    The query parameter lets <img src> and download links work, since browsers
    cannot attach headers to those requests."""
    header = request.headers.get("Authorization", "")
    if header.lower().startswith("bearer "):
        return header[7:].strip()
    return request.args.get("token")


def login_required(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        token = get_request_token()
        if not token:
            return error("Authentication required. Please log in.", 401)
        user = user_model.user_for_token(get_db(), token)
        if user is None:
            return error("Your session has expired or is invalid. Please log in again.", 401)
        g.user = user
        g.token = token
        return view(*args, **kwargs)

    return wrapper
