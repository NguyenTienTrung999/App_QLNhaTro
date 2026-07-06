import os
import pymysql
from dotenv import load_dotenv

load_dotenv()

host = os.environ.get("MYSQL_HOST", "localhost")
port = int(os.environ.get("MYSQL_PORT", "3306"))
user = os.environ.get("MYSQL_USER", "root")
password = os.environ.get("MYSQL_PASSWORD", "")
db_name = os.environ.get("MYSQL_DB", "ql_nhatro")

conn = pymysql.connect(
    host=host,
    port=port,
    user=user,
    password=password,
    database=db_name
)
cursor = conn.cursor(pymysql.cursors.DictCursor)

cursor.execute("SELECT id, name, image_url, status FROM rooms WHERE id = 'b463484b-d358-423a-b1a4-2d26d6c9b56c'")
rows = cursor.fetchall()
print("Rooms matching P.205 (Khu B):")
for row in rows:
    print(f"ID: {row['id']}, Name: {row['name']}, Image URL (truncated): {str(row['image_url'])[:100]}, Status: {row['status']}")

# Test Api.db_query for rooms
import time
from main import Api
api = Api()
t0 = time.time()
res = api.db_query(
    table="rooms",
    action="select",
    select_str="*, zones(id, name), tenants(id, full_name)"
)
t1 = time.time()
print(f"\nAPI Response for rooms loaded in {t1 - t0:.4f}s:")
print(f"Loaded {len(res.get('data', []))} rooms.")
if res.get('data'):
    print("Sample room:", {k: v for k, v in res['data'][0].items() if k != 'image_url'})

cursor.close()
conn.close()
