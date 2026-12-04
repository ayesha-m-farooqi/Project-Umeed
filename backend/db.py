import psycopg2
from psycopg2 import sql
from contextlib import contextmanager
import psycopg2.extras

from config import Config

# print(Config.DATABASE_URL)
@contextmanager
def get_cursor(commit=True):
    """Yeilds a dict cursor. COmmits on success, rolls back on error"""
    conn = psycopg2.connect(
    host="localhost",
    port="5432",
    database="umeed",
    user="postgres",
    password="##post##"
)
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cursor:
            yield cursor
            if commit:
                conn.commit()
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        conn.close()

def get_user_language(user_id):
    """Returns the user's language code (e.g. 'ur'), or None if the user doesn't exist."""
    with get_cursor(commit=False) as cur:
        cur.execute("SELECT language FROM users WHERE id = %s", (user_id,))
        row = cur.fetchone()
    return row["language"] if row else None