"""Consistent JSON responses."""
from flask import jsonify


def error(message, status=400, **extra):
    payload = {"success": False, "error": message}
    payload.update(extra)
    return jsonify(payload), status


def ok(data=None, status=200, message=None):
    payload = {"success": True}
    if message:
        payload["message"] = message
    if data is not None:
        payload.update(data)
    return jsonify(payload), status
