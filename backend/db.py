import psycopg2
from psycopg2 import sql
from contextlib import contextmanager
import psycopg2.extras

from config import Config

@contextmanager
def get_cursor(commit=True):
    """Yeilds a dict cursor. COmmits on success, rolls back on error"""
    conn = psycopg2.connect(Config.DATABASE_URL)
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