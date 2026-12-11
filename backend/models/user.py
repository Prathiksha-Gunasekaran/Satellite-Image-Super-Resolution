"""Data access for users and login sessions."""
import datetime as dt
import hashlib
import secrets

from werkzeug.security import check_password_hash, generate_password_hash


def _now():
    # naive UTC timestamp, same format as SQLite's datetime('now')
    return dt.datetime.now(dt.timezone.utc).replace(tzinfo=None, microsecond=0)


def _hash_token(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def public_user(row):
    return {"id": row["id"], "username": row["username"], "email": row["email"], "created_at": row["created_at"]}


def find_by_email(db, email):
    return db.execute("SELECT * FROM users WHERE lower(email) = lower(?)", (email,)).fetchone()


def find_by_username(db, username):
    return db.execute("SELECT * FROM users WHERE lower(username) = lower(?)", (username,)).fetchone()


def find_by_login(db, identifier):
    """Login accepts either e-mail or username."""
    return find_by_email(db, identifier) or find_by_username(db, identifier)


def create_user(db, username, email, password):
    cur = db.execute(
        "INSERT INTO users (username, email, password) VALUES (?, ?, ?)",
        (username, email.lower(), generate_password_hash(password)),
    )
    db.commit()
    return db.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()


def verify_password(row, password):
    return check_password_hash(row["password"], password)


def create_session(db, user_id, hours):
    token = secrets.token_urlsafe(32)
    expires = _now() + dt.timedelta(hours=hours)
    db.execute(
        "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
        (user_id, _hash_token(token), expires.isoformat(sep=" ")),
    )
    db.execute("DELETE FROM sessions WHERE expires_at < ?", (_now().isoformat(sep=" "),))
    db.commit()
    return token, expires


def user_for_token(db, token):
    return db.execute(
        "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id "
        "WHERE s.token_hash = ? AND s.expires_at > ?",
        (_hash_token(token), _now().isoformat(sep=" ")),
    ).fetchone()


def delete_session(db, token):
    db.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash_token(token),))
    db.commit()
