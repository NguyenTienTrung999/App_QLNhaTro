import os
import pymysql
from dotenv import load_dotenv

load_dotenv()

host = os.environ.get("MYSQL_HOST", "localhost")
port = int(os.environ.get("MYSQL_PORT", "3306"))
user = os.environ.get("MYSQL_USER", "root")
password = os.environ.get("MYSQL_PASSWORD", "")
db_name = os.environ.get("MYSQL_DB", "ql_nhatro")

def alter_schema():
    print(f"Connecting to MySQL database {db_name} at {host}:{port}...")
    try:
        conn = pymysql.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database=db_name,
            autocommit=True
        )
        cursor = conn.cursor()

        # Create services table if missing
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS services (
            id VARCHAR(36) PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            price DECIMAL(10, 2) NOT NULL DEFAULT 0,
            unit VARCHAR(50) NOT NULL,
            icon VARCHAR(50) DEFAULT 'Zap',
            status VARCHAR(50) NOT NULL DEFAULT 'active',
            description TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
        """)
        print("Success: Created table services if not exists")

        # Create notifications table if missing
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS notifications (
            id VARCHAR(64) PRIMARY KEY,
            type VARCHAR(50) NOT NULL,
            title VARCHAR(255) NOT NULL,
            message TEXT NOT NULL,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
            invoice_id VARCHAR(36) NULL,
            mutation_info JSON NULL
        );
        """)
        print("Success: Created table notifications if not exists")

        # Create messages table if missing
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS messages (
            id VARCHAR(36) PRIMARY KEY,
            tenant_id VARCHAR(36) NOT NULL,
            sender VARCHAR(50) NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
            FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
        );
        """)
        print("Success: Created table messages if not exists")

        # Create accounts table if missing
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS accounts (
            id VARCHAR(36) PRIMARY KEY,
            username VARCHAR(255) UNIQUE NOT NULL,
            password VARCHAR(255) NOT NULL,
            role VARCHAR(50) NOT NULL,
            target_id VARCHAR(36) NULL,
            display_name VARCHAR(255) NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
        """)
        print("Success: Created table accounts if not exists")

        # Create expenses table if missing
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS expenses (
            id VARCHAR(36) PRIMARY KEY,
            type VARCHAR(50) NOT NULL,
            description VARCHAR(255) NOT NULL,
            amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
            room_id VARCHAR(36) NULL,
            expense_date DATE NOT NULL,
            is_auto_recurring BOOLEAN DEFAULT FALSE,
            last_generated_month VARCHAR(7) NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
            FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL
        );
        """)
        print("Success: Created table expenses if not exists")

        # Seed admin account if empty
        cursor.execute("""
        INSERT IGNORE INTO accounts (id, username, password, role, display_name)
        VALUES ('admin-uuid-fixed', 'admin@example.com', 'admin', 'admin', 'Quản trị viên');
        """)

        # Seed accounts for existing tenants who have an id_card
        cursor.execute("""
        INSERT IGNORE INTO accounts (id, username, password, role, target_id, display_name)
        SELECT UUID(), id_card, id_card, 'tenant', id, full_name
        FROM tenants
        WHERE id_card IS NOT NULL AND id_card != '' AND id NOT IN (
            SELECT IFNULL(target_id, '') FROM (SELECT target_id FROM accounts WHERE role = 'tenant') AS tmp
        );
        """)
        print("Success: Seeded accounts table")

        # Seed services table if empty
        cursor.execute("SELECT COUNT(*) as count FROM services")
        if cursor.fetchone()[0] == 0:
            cursor.execute("""
            INSERT INTO services (id, name, price, unit, icon, status, description) VALUES
            ('service-elec-uuid', 'Điện', 3500, 'kWh', 'Zap', 'active', 'Tiền điện sinh hoạt tính theo số chỉ công tơ'),
            ('service-water-uuid', 'Nước', 15000, 'm3', 'Droplet', 'active', 'Tiền nước sinh hoạt tính theo m3 tiêu thụ'),
            ('service-net-uuid', 'Internet', 100000, 'tháng', 'Wifi', 'active', 'Phí internet / wifi tốc độ cao dùng chung'),
            ('service-clean-uuid', 'Rác & Vệ sinh', 50000, 'tháng', 'Trash2', 'active', 'Phí vệ sinh hành lang, thu gom rác thải');
            """)
            print("Success: Seeded services table")

        print("Executing ALTER TABLE statements...")

        # Alter table statements to match latest schema
        alterations = [
            # Zones
            ("ALTER TABLE zones MODIFY COLUMN image_url LONGTEXT", "Modified zones.image_url to LONGTEXT"),
            ("ALTER TABLE zones ADD COLUMN address VARCHAR(255) NULL", "Added address to zones"),
            ("ALTER TABLE zones ADD COLUMN manager_phone VARCHAR(50) NULL", "Added manager_phone to zones"),
            # Rooms
            ("ALTER TABLE rooms ADD COLUMN image_url LONGTEXT NULL", "Added image_url to rooms"),
            # Tenants
            ("ALTER TABLE tenants MODIFY COLUMN avatar_url LONGTEXT", "Modified tenants.avatar_url to LONGTEXT"),
            # Contracts
            ("ALTER TABLE contracts MODIFY COLUMN end_date DATE NULL", "Modified contracts.end_date to be nullable"),
            # Notifications
            ("ALTER TABLE notifications MODIFY COLUMN id VARCHAR(64)", "Modified notifications.id to VARCHAR(64)"),
            # Invoices (Inflow / Debt management)
            ("ALTER TABLE invoices ADD COLUMN amount_paid DECIMAL(12, 2) DEFAULT 0.00", "Added amount_paid to invoices"),
            ("ALTER TABLE invoices ADD COLUMN old_debt DECIMAL(12, 2) DEFAULT 0.00", "Added old_debt to invoices")
        ]

        for sql, msg in alterations:
            try:
                cursor.execute(sql)
                print(f"Success: {msg}")
            except Exception as e:
                # Catch "Duplicate column" error (1060) safely
                if e.args[0] == 1060:
                    print(f"Info: Column already exists for - {msg}")
                else:
                    print(f"Error executing [{sql}]: {e}")

        cursor.close()
        conn.close()
        print("Database schema successfully upgraded!")

    except Exception as e:
        print(f"Failed to connect or alter MySQL: {e}")

if __name__ == "__main__":
    alter_schema()
