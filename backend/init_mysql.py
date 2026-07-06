import os
import pymysql
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

host = os.environ.get("MYSQL_HOST", "localhost")
port = int(os.environ.get("MYSQL_PORT", "3306"))
user = os.environ.get("MYSQL_USER", "root")
password = os.environ.get("MYSQL_PASSWORD", "")
db_name = os.environ.get("MYSQL_DB", "ql_nhatro")

def initialize_database():
    print(f"Connecting to MySQL server at {host}:{port} as {user}...")
    try:
        # Connect to MySQL server without database selected first
        conn = pymysql.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            autocommit=True
        )
        cursor = conn.cursor()
        
        # Read schema file
        schema_path = os.path.join(os.path.dirname(__file__), "mysql_schema.sql")
        if not os.path.exists(schema_path):
            print(f"Error: mysql_schema.sql not found at {schema_path}")
            return
            
        with open(schema_path, "r", encoding="utf-8") as f:
            sql_script = f.read()

        # Parse and split statements
        # Since MySQL statements are terminated by ';', we can split them
        # simple parsing while ignoring comments and empty lines
        statements = []
        current_stmt = []
        for line in sql_script.splitlines():
            cleaned_line = line.strip()
            if not cleaned_line or cleaned_line.startswith("--") or cleaned_line.startswith("#"):
                continue
            current_stmt.append(line)
            if cleaned_line.endswith(";"):
                statements.append("\n".join(current_stmt))
                current_stmt = []

        print("Executing schema statements...")
        for stmt in statements:
            if not stmt.strip():
                continue
            try:
                cursor.execute(stmt)
            except Exception as e:
                print(f"Warning/Error executing statement:\n{stmt}\nError: {e}\n")
                
        print("MySQL Database successfully initialized with tables and mock data!")
        cursor.close()
        conn.close()
        
    except Exception as e:
        print(f"Failed to connect or initialize MySQL: {e}")

if __name__ == "__main__":
    initialize_database()
