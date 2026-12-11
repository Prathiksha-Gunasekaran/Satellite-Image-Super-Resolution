"""Input validation helpers."""
import re

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,30}$")


def validate_username(username):
    if not username:
        return "Username is required."
    if not USERNAME_RE.match(username):
        return "Username must be 3-30 characters: letters, numbers, '_', '.' or '-'."
    return None


def validate_email(email):
    if not email:
        return "Email is required."
    if len(email) > 254 or not EMAIL_RE.match(email):
        return "Please enter a valid email address."
    return None


def validate_password(password):
    """At least 8 characters with an upper-case letter, a lower-case letter and a digit."""
    if not password:
        return "Password is required."
    problems = []
    if len(password) < 8:
        problems.append("at least 8 characters")
    if not re.search(r"[A-Z]", password):
        problems.append("an uppercase letter")
    if not re.search(r"[a-z]", password):
        problems.append("a lowercase letter")
    if not re.search(r"\d", password):
        problems.append("a number")
    if len(password) > 128:
        return "Password must be at most 128 characters."
    if problems:
        return "Password must contain " + ", ".join(problems) + "."
    return None


def allowed_file(filename, allowed_extensions):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in allowed_extensions


def parse_int(value, default=None):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default
