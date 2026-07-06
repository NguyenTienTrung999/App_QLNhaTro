import os
import random
import uuid
import json
import datetime
import pymysql
from dotenv import load_dotenv

load_dotenv()

host = os.environ.get("MYSQL_HOST", "localhost")
port = int(os.environ.get("MYSQL_PORT", "3306"))
user = os.environ.get("MYSQL_USER", "root")
password = os.environ.get("MYSQL_PASSWORD", "")
db_name = os.environ.get("MYSQL_DB", "ql_nhatro")

# Lists for generating realistic Vietnamese names
SURNAMES = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý", "Huỳnh"]
MIDDLE_NAMES_MALE = ["Văn", "Đức", "Minh", "Quốc", "Hữu", "Hoàng", "Anh", "Tuấn", "Xuyên", "Duy", "Thanh", "Mạnh", "Tiến"]
MIDDLE_NAMES_FEMALE = ["Thị", "Ngọc", "Thu", "Phương", "Kim", "Quỳnh", "Thanh", "Như", "Hồng", "Mai", "Cát", "Minh"]
FIRST_NAMES_MALE = ["Anh", "Bình", "Cường", "Dũng", "Hải", "Hùng", "Huy", "Khánh", "Minh", "Nam", "Phong", "Quân", "Sơn", "Tuấn", "Đạt", "Khoa", "Kiệt", "Lộc", "Phúc", "Thịnh", "Khải", "Tùng"]
FIRST_NAMES_FEMALE = ["Anh", "Chi", "Dương", "Giang", "Hà", "Hoa", "Lan", "Linh", "Mai", "Nga", "Nhi", "Oanh", "Phương", "Trang", "Vy", "Yến", "Thảo", "Huyền", "Trinh", "Tú", "Thư", "Ngọc"]

HOMETOWNS = ["Hải Phòng", "Hà Nội", "Đà Nẵng", "TP. Hồ Chí Minh", "Cần Thơ", "Nghệ An", "Thanh Hóa", "Quảng Ninh", "Nam Định", "Thái Bình", "Lâm Đồng", "Đồng Nai", "Bình Dương", "Khánh Hòa", "Thừa Thiên Huế", "Bắc Giang", "Hải Dương"]
OCCUPATIONS = ["Kỹ sư phần mềm", "Nhân viên văn phòng", "Sinh viên", "Giáo viên", "Kế toán", "Kỹ sư xây dựng", "Nhân viên bán hàng", "Thiết kế đồ họa", "Bác sĩ", "Dược sĩ", "Kinh doanh tự do"]
UTILITIES_POOL = ["Điều hòa", "Bình nóng lạnh", "Tủ quần áo", "Giường đệm", "Kệ bếp", "Ban công", "Máy giặt", "Tủ lạnh"]

STREETS = ["Nguyễn Trãi", "Lê Lợi", "Đường Láng", "Trần Hưng Đạo", "Giải Phóng", "Cầu Giấy", "Kim Mã", "Chùa Bộc", "Bạch Mai", "Trường Chinh", "Cộng Hòa", "Cách Mạng Tháng Tám", "Nguyễn Thị Minh Khai", "Điện Biên Phủ"]
DISTRICTS = ["Đống Đa", "Ba Đình", "Cầu Giấy", "Hai Bà Trưng", "Hoàn Kiếm", "Thanh Xuân", "Tân Bình", "Quận 1", "Quận 3", "Quận 10", "Bình Thạnh", "Gò Vấp"]

def generate_vietnamese_name():
    gender = random.choice(["male", "female"])
    surname = random.choice(SURNAMES)
    if gender == "male":
        middle = random.choice(MIDDLE_NAMES_MALE)
        first = random.choice(FIRST_NAMES_MALE)
    else:
        middle = random.choice(MIDDLE_NAMES_FEMALE)
        first = random.choice(FIRST_NAMES_FEMALE)
    
    # Randomly skip middle name or add second middle name
    r = random.random()
    if r < 0.05:
        name = f"{surname} {first}"
    elif r < 0.2:
        extra_middle = random.choice(MIDDLE_NAMES_MALE if gender == "male" else MIDDLE_NAMES_FEMALE)
        while extra_middle == middle:
            extra_middle = random.choice(MIDDLE_NAMES_MALE if gender == "male" else MIDDLE_NAMES_FEMALE)
        name = f"{surname} {middle} {extra_middle} {first}"
    else:
        name = f"{surname} {middle} {first}"
    return name, "Nam" if gender == "male" else "Nữ"

def generate_phone():
    prefixes = ["090", "091", "092", "093", "094", "096", "097", "098", "086", "088", "089", "032", "033", "034", "035", "036", "037", "038", "039", "070", "076", "077", "078", "079", "056", "058"]
    prefix = random.choice(prefixes)
    suffix = "".join([str(random.randint(0, 9)) for _ in range(7)])
    return f"{prefix} {suffix[:3]} {suffix[3:]}"

def generate_cccd():
    return "0" + "".join([str(random.randint(0, 9)) for _ in range(11)])

def generate_address():
    street = random.choice(STREETS)
    district = random.choice(DISTRICTS)
    city = "Hà Nội" if district in ["Đống Đa", "Ba Đình", "Cầu Giấy", "Hai Bà Trưng", "Hoàn Kiếm", "Thanh Xuân"] else "TP. Hồ Chí Minh"
    return f"Số {random.randint(1, 450)} {street}, Q. {district}, {city}"

def populate_data():
    print("Connecting to MySQL to populate real data with police registration columns...")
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
        
        # Clear existing tables first to ensure clean state
        cursor.execute("SET FOREIGN_KEY_CHECKS = 0;")
        cursor.execute("TRUNCATE TABLE invoices;")
        cursor.execute("TRUNCATE TABLE contracts;")
        cursor.execute("TRUNCATE TABLE tenants;")
        cursor.execute("TRUNCATE TABLE rooms;")
        cursor.execute("TRUNCATE TABLE zones;")
        cursor.execute("SET FOREIGN_KEY_CHECKS = 1;")
        
        # 1. Generate 5 Zones
        zones_data = [
            ("Khu A", "Căn hộ dịch vụ cao cấp - Thích hợp cho người đi làm, quản lý", "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80", "active"),
            ("Khu B", "Nhà trọ giá rẻ sinh viên - Gần các trường đại học lớn", "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=800&q=80", "active"),
            ("Khu C", "Chung cư mini gia đình - Không gian yên tĩnh, an ninh cao", "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80", "active"),
            ("Khu D", "Khu nhà trọ công nhân - Chi phí tối ưu, gần khu công nghiệp", "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80", "active"),
            ("Khu E", "Nhà nguyên căn chia phòng - Không gian sống chung văn minh", "https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=800&q=80", "active")
        ]
        
        zone_ids = []
        for zone in zones_data:
            z_id = str(uuid.uuid4())
            zone_ids.append(z_id)
            cursor.execute(
                "INSERT INTO zones (id, name, description, image_url, status) VALUES (%s, %s, %s, %s, %s)",
                (z_id, zone[0], zone[1], zone[2], zone[3])
            )
        print("Generated 5 Zones.")

        # 2. Generate 20 Rooms per Zone (Total 100 Rooms)
        rooms = []  # list of dicts keeping track of room info
        for z_idx, z_id in enumerate(zone_ids):
            # Price and Area parameters based on Zone type
            if z_idx == 0:     # Khu A
                base_price, price_var = 4500000, 1500000
                base_area, area_var = 25, 10
            elif z_idx == 1:   # Khu B
                base_price, price_var = 1800000, 600000
                base_area, area_var = 15, 5
            elif z_idx == 2:   # Khu C
                base_price, price_var = 3200000, 1000000
                base_area, area_var = 22, 8
            elif z_idx == 3:   # Khu D
                base_price, price_var = 1400000, 500000
                base_area, area_var = 12, 4
            else:              # Khu E
                base_price, price_var = 2800000, 900000
                base_area, area_var = 18, 6

            for r_num in range(1, 21):
                # Room number format: Floor + Room number. E.g., Floor 1-4, 5 rooms per floor
                floor = (r_num - 1) // 5 + 1
                room_in_floor = (r_num - 1) % 5 + 1
                room_name = f"P.{floor}0{room_in_floor}"
                
                room_id = str(uuid.uuid4())
                rent_price = int(base_price + random.randint(0, price_var) // 50000 * 50000)
                area = float(round(base_area + random.uniform(0, area_var), 1))
                
                # Pick 3 to 6 random utilities
                utilities = random.sample(UTILITIES_POOL, random.randint(3, 6))
                
                rooms.append({
                    "id": room_id,
                    "zone_id": z_id,
                    "name": f"{zones_data[z_idx][0]} - {room_name}",
                    "rent_price": rent_price,
                    "area": area,
                    "status": "available", # Will be updated depending on tenants distribution
                    "utilities": utilities,
                    "image_url": zones_data[z_idx][2] # Use the zone's representative image as default room image
                })
        
        # 3. Distribute 100 tenants into rooms
        # We need total 100 tenants.
        # Let's decide room occupancies:
        # - 40 rooms will have exactly 1 tenant  = 40 tenants
        # - 15 rooms will have exactly 2 tenants = 30 tenants
        # - 10 rooms will have exactly 3 tenants = 30 tenants
        # Total rooms occupied = 40 + 15 + 10 = 65 rooms.
        # Total tenants = 40 + 30 + 30 = 100 tenants.
        # The remaining 35 rooms will be vacant (available).
        
        # Shuffle rooms to distribute randomly
        random.shuffle(rooms)
        
        occupied_rooms_1 = rooms[0:40]
        occupied_rooms_2 = rooms[40:55]
        occupied_rooms_3 = rooms[55:65]
        vacant_rooms = rooms[65:100]
        
        # Mark statuses
        for r in occupied_rooms_1 + occupied_rooms_2 + occupied_rooms_3:
            r["status"] = "occupied"
        for r in vacant_rooms:
            r["status"] = "available"
            
        # Write all rooms to DB
        for r in rooms:
            cursor.execute(
                "INSERT INTO rooms (id, zone_id, name, rent_price, area, status, utilities, image_url) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                (r["id"], r["zone_id"], r["name"], r["rent_price"], r["area"], r["status"], json.dumps(r["utilities"]), r["image_url"])
            )
        print("Generated 100 Rooms across 5 Zones.")

        # 4. Generate 100 Tenants and insert into DB
        tenants = []
        for _ in range(100):
            t_id = str(uuid.uuid4())
            name, gender = generate_vietnamese_name()
            phone = generate_phone()
            cccd = generate_cccd()
            id_date = (datetime.date.today() - datetime.timedelta(days=random.randint(365, 365*6))).isoformat()
            hometown = random.choice(HOMETOWNS)
            
            # Make occupation optional: 10% chance of being None/null
            occupation = None if random.random() < 0.1 else random.choice(OCCUPATIONS)
            
            birth_year = str(random.randint(1985, 2007))
            permanent_address = generate_address()
            
            cursor.execute(
                "INSERT INTO tenants (id, full_name, phone, id_card, id_card_date, id_card_place, hometown, occupation, gender, birth_year, permanent_address, reason) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (t_id, name, phone, cccd, id_date, "Cục CSQLHC về trật tự xã hội", hometown, occupation, gender, birth_year, permanent_address, "Thuê nhà để ở")
            )
            tenants.append(t_id)
        print("Generated 100 Tenants with real Vietnamese names and temporary residence fields.")

        # 5. Create Contracts & Invoices for occupied rooms
        tenant_idx = 0
        
        def process_room_occupants(room, num_occupants):
            nonlocal tenant_idx
            occupants = []
            for _ in range(num_occupants):
                occupants.append(tenants[tenant_idx])
                tenant_idx += 1
            
            # Primary tenant for the invoices
            primary_tenant = occupants[0]
            
            # Create Contract for EVERY occupant in the room so they are all assigned
            for occupant in occupants:
                contract_id = str(uuid.uuid4())
                start_date = datetime.date(2025, random.randint(1, 12), random.randint(1, 28))
                
                # Contract end_date is mandatory in MySQL
                contract_end_date = (start_date + datetime.timedelta(days=365)).isoformat()
                
                # Make tenant departure date (temporary residence end) optional: 15% chance of being None
                tenant_departure_val = None if random.random() < 0.15 else contract_end_date
                    
                # Make deposit optional: 10% chance of being 0
                deposit = 0 if random.random() < 0.1 else room["rent_price"]
                
                cursor.execute(
                    "INSERT INTO contracts (id, room_id, tenant_id, start_date, end_date, deposit, status) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                    (contract_id, room["id"], occupant, start_date.isoformat(), contract_end_date, deposit, "active")
                )
                
                # Update occupant's arrival and departure dates
                cursor.execute(
                    "UPDATE tenants SET arrival_date = %s, departure_date = %s WHERE id = %s",
                    (start_date.isoformat(), tenant_departure_val, occupant)
                )
            
            # Create Invoice for May (Paid) and June (Pending/Paid)
            # May Invoice
            invoice_may_id = str(uuid.uuid4())
            elec_prev = random.randint(100, 1000)
            elec_curr = elec_prev + random.randint(80, 250)
            water_prev = random.randint(20, 200)
            water_curr = water_prev + random.randint(5, 15)
            
            elec_price = 3500
            water_price = 15000
            internet_price = 100000
            cleaning_price = 50000
            base_rent = room["rent_price"]
            
            total_may = (
                base_rent + 
                (elec_curr - elec_prev) * elec_price + 
                (water_curr - water_prev) * water_price + 
                internet_price + 
                cleaning_price
            )
            
            cursor.execute(
                "INSERT INTO invoices (id, room_id, tenant_id, billing_month, electricity_prev, electricity_curr, electricity_price, water_prev, water_curr, water_price, internet_price, cleaning_price, base_rent, total_amount, payment_date, payment_method, status) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (invoice_may_id, room["id"], primary_tenant, "2026-05", elec_prev, elec_curr, elec_price, water_prev, water_curr, water_price, internet_price, cleaning_price, base_rent, total_may, "2026-05-05", "transfer", "paid")
            )
            
            # June Invoice
            invoice_june_id = str(uuid.uuid4())
            elec_prev_june = elec_curr
            elec_curr_june = elec_prev_june + random.randint(80, 250)
            water_prev_june = water_curr
            water_curr_june = water_prev_june + random.randint(5, 15)
            
            total_june = (
                base_rent + 
                (elec_curr_june - elec_prev_june) * elec_price + 
                (water_curr_june - water_prev_june) * water_price + 
                internet_price + 
                cleaning_price
            )
            
            # June is randomly paid or pending
            status = random.choice(["paid", "pending"])
            pay_date = "2026-06-05" if status == "paid" else None
            pay_method = "transfer" if status == "paid" else None
            
            cursor.execute(
                "INSERT INTO invoices (id, room_id, tenant_id, billing_month, electricity_prev, electricity_curr, electricity_price, water_prev, water_curr, water_price, internet_price, cleaning_price, base_rent, total_amount, payment_date, payment_method, status) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (invoice_june_id, room["id"], primary_tenant, "2026-06", elec_prev_june, elec_curr_june, elec_price, water_prev_june, water_curr_june, water_price, internet_price, cleaning_price, base_rent, total_june, pay_date, pay_method, status)
            )

        for room in occupied_rooms_1:
            process_room_occupants(room, 1)
        for room in occupied_rooms_2:
            process_room_occupants(room, 2)
        for room in occupied_rooms_3:
            process_room_occupants(room, 3)
            
        print("Generated Active Contracts, Invoices and linked occupant temporary dates.")
        
        cursor.close()
        conn.close()
        print("\nSuccessfully populated 100% realistic police registration data in MySQL!")
        
    except Exception as e:
        print(f"Error populating data: {e}")

if __name__ == "__main__":
    populate_data()
