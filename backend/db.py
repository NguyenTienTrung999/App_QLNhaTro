import os
import pymysql
import pymysql.cursors
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

def get_connection():
    return pymysql.connect(
        host=os.environ.get("MYSQL_HOST", "localhost"),
        port=int(os.environ.get("MYSQL_PORT", "3306")),
        user=os.environ.get("MYSQL_USER", "root"),
        password=os.environ.get("MYSQL_PASSWORD", ""),
        database=os.environ.get("MYSQL_DB", "ql_nhatro"),
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=True
    )

def query_db(sql, args=(), one=False):
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute(sql, args)
            rv = cursor.fetchall()
            return (rv[0] if rv else None) if one else rv
    except Exception as e:
        print(f"Database query error: {e}\nSQL: {stmt_preview(sql, args)}")
        raise e
    finally:
        conn.close()

def execute_db(sql, args=()):
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute(sql, args)
            last_id = cursor.lastrowid
            row_count = cursor.rowcount
            return {"lastrowid": last_id, "rowcount": row_count}
    except Exception as e:
        print(f"Database execution error: {e}\nSQL: {stmt_preview(sql, args)}")
        raise e
    finally:
        conn.close()

def stmt_preview(sql, args):
    try:
        return sql % args
    except Exception:
        return f"{sql} with args {args}"
