"""
Create the SQLite database and tables.

    python init_db.py

(The server also does this automatically on start-up, so running this script
is optional. It is handy to check that everything is set up correctly.)
"""
import os
import sqlite3

from config import Config
from database.db import init_db

if __name__ == "__main__":
    init_db(Config.DATABASE_PATH)
    for folder in (Config.UPLOAD_FOLDER, Config.OUTPUT_FOLDER):
        os.makedirs(folder, exist_ok=True)
    conn = sqlite3.connect(Config.DATABASE_PATH)
    tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
    conn.close()
    print(f"Database ready: {Config.DATABASE_PATH}")
    print(f"Tables: {', '.join(tables)}")
