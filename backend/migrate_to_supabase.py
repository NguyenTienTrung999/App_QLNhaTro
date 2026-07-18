import os
import sys
import pymysql
import requests
import json
from dotenv import load_dotenv

load_dotenv()

# MySQL details
mysql_host = os.environ.get("MYSQL_HOST", "localhost")
mysql_port = int(os.environ.get("MYSQL_PORT", "3306"))
mysql_user = os.environ.get("MYSQL_USER", "root")
mysql_password = os.environ.get("MYSQL_PASSWORD", "")
mysql_db = os.environ.get("MYSQL_DB", "ql_nhatro")

def run_migration(supabase_url, supabase_service_role_key):
    print("=== STARTING SUPABASE CLOUD MIGRATION ===")
    
    # Clean URL
    supabase_url = supabase_url.strip().rstrip('/')
    headers = {
        "apikey": supabase_service_role_key.strip(),
        "Authorization": f"Bearer {supabase_service_role_key.strip()}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates"
    }

    # Connect to MySQL
    print(f"Connecting to local MySQL database: {mysql_db}...")
    conn = pymysql.connect(
        host=mysql_host,
        port=mysql_port,
        user=mysql_user,
        password=mysql_password,
        database=mysql_db,
        cursorclass=pymysql.cursors.DictCursor
    )
    cursor = conn.cursor()

    tables = ["zones", "rooms", "tenants", "contracts", "invoices", "services", "messages", "accounts", "expenses", "notifications"]
    
    try:
        # Check connection to Supabase
        test_req = requests.get(f"{supabase_url}/rest/v1/zones?select=id", headers=headers)
        if test_req.status_code not in [200, 201]:
            print(f"Error testing Supabase connection: {test_req.status_code} - {test_req.text}")
            print("Please ensure tables exist on Supabase. Let's try migrating data anyway...")

        for table in tables:
            print(f"\nMigrating table '{table}'...")
            cursor.execute(f"SELECT * FROM {table}")
            rows = cursor.fetchall()
            
            if not rows:
                print(f"Table '{table}' has no records. Skipping...")
                continue
                
            print(f"Found {len(rows)} records in local MySQL '{table}'. Uploading to Supabase...")
            
            # Prepare rows payload
            payload = []
            for r in rows:
                clean_row = {}
                for k, v in r.items():
                    # Handle decimal fields
                    if hasattr(v, 'to_eng_string') or type(v).__name__ == 'Decimal':
                        clean_row[k] = float(v)
                    # Handle datetime/date fields
                    elif hasattr(v, 'isoformat'):
                        clean_row[k] = v.isoformat()
                    # Handle JSON fields
                    elif k in ["utilities", "mutation_info"] and isinstance(v, str):
                        try:
                            clean_row[k] = json.loads(v)
                        except Exception:
                            clean_row[k] = v
                    else:
                        clean_row[k] = v
                payload.append(clean_row)
            
            # Chunk upload if too large
            chunk_size = 50
            for i in range(0, len(payload), chunk_size):
                chunk = payload[i:i+chunk_size]
                res = requests.post(f"{supabase_url}/rest/v1/{table}", headers=headers, json=chunk)
                if res.status_code not in [200, 201]:
                    print(f"Error inserting chunk into '{table}': {res.status_code} - {res.text}")
                else:
                    print(f"Uploaded chunk {i//chunk_size + 1} ({len(chunk)} rows) to Supabase.")

        print("\n=== SUPABASE CLOUD MIGRATION COMPLETED SUCCESSFULLY ===")
    
    except Exception as e:
        print(f"Migration failed: {e}")
    finally:
        cursor.close()
        conn.close()

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python migrate_to_supabase.py <supabase_url> <supabase_service_role_or_anon_key>")
        sys.exit(1)
    
    run_migration(sys.argv[1], sys.argv[2])
