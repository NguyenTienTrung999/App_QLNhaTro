-- MySQL SQL Schema for Room Rental Management App (App_QL_NhaTro)

CREATE DATABASE IF NOT EXISTS ql_nhatro;
USE ql_nhatro;

-- Drop tables if exist in reverse order of creation
DROP TABLE IF EXISTS invoices;
DROP TABLE IF EXISTS contracts;
DROP TABLE IF EXISTS tenants;
DROP TABLE IF EXISTS rooms;
DROP TABLE IF EXISTS zones;

-- 1. Create Zones (Khu vực) Table
CREATE TABLE zones (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    image_url LONGTEXT,
    address VARCHAR(255),
    manager_phone VARCHAR(50),
    status VARCHAR(50) NOT NULL DEFAULT 'active', -- 'active', 'maintenance'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 2. Create Rooms (Phòng trọ) Table
CREATE TABLE rooms (
    id VARCHAR(36) PRIMARY KEY,
    zone_id VARCHAR(36),
    name VARCHAR(255) NOT NULL,
    rent_price DECIMAL(12, 2) NOT NULL DEFAULT 0,
    area DECIMAL(8, 2) NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'available', -- 'available', 'occupied', 'maintenance'
    utilities JSON, -- Stores utilities array as JSON
    image_url LONGTEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE SET NULL
);

-- 3. Create Tenants (Khách thuê) Table
CREATE TABLE tenants (
    id VARCHAR(36) PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    id_card VARCHAR(50),
    id_card_date DATE,
    id_card_place VARCHAR(255),
    hometown VARCHAR(255),
    occupation VARCHAR(255),
    avatar_url LONGTEXT,
    gender VARCHAR(10) DEFAULT 'Nam',
    birth_year VARCHAR(10),
    permanent_address VARCHAR(255),
    reason VARCHAR(255) DEFAULT 'Thuê nhà để ở',
    arrival_date DATE,
    departure_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 4. Create Contracts (Hợp đồng) Table
CREATE TABLE contracts (
    id VARCHAR(36) PRIMARY KEY,
    room_id VARCHAR(36),
    tenant_id VARCHAR(36),
    start_date DATE NOT NULL,
    end_date DATE NULL,
    deposit DECIMAL(12, 2) NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'active', -- 'active', 'terminated', 'expired'
    contract_file_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE RESTRICT,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
);

-- 5. Create Invoices (Hóa đơn) Table
CREATE TABLE invoices (
    id VARCHAR(36) PRIMARY KEY,
    room_id VARCHAR(36),
    tenant_id VARCHAR(36),
    billing_month VARCHAR(7) NOT NULL, -- format 'YYYY-MM'
    electricity_prev DECIMAL(10, 2) NOT NULL DEFAULT 0,
    electricity_curr DECIMAL(10, 2) NOT NULL DEFAULT 0,
    electricity_price DECIMAL(10, 2) NOT NULL DEFAULT 3500,
    water_prev DECIMAL(10, 2) NOT NULL DEFAULT 0,
    water_curr DECIMAL(10, 2) NOT NULL DEFAULT 0,
    water_price DECIMAL(10, 2) NOT NULL DEFAULT 15000,
    internet_price DECIMAL(10, 2) NOT NULL DEFAULT 100000,
    cleaning_price DECIMAL(10, 2) NOT NULL DEFAULT 50000,
    base_rent DECIMAL(12, 2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    payment_date DATE,
    payment_method VARCHAR(50), -- 'transfer', 'cash'
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'paid', 'pending', 'overdue'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE RESTRICT,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
);

-- Insert premium mock data matching the original Supabase mock data
INSERT INTO zones (id, name, description, image_url, status) VALUES
('zone-a-uuid-placeholder-1234', 'Khu nhà A', 'Căn hộ dịch vụ cao cấp', 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80', 'active'),
('zone-b-uuid-placeholder-5678', 'Khu nhà B', 'Nhà trọ giá rẻ cho sinh viên', 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=800&q=80', 'active'),
('zone-c-uuid-placeholder-9012', 'Khu nhà C', 'Khu chung cư mini', 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80', 'active');

INSERT INTO rooms (id, zone_id, name, rent_price, area, status, utilities) VALUES
('room-101-uuid-placeholder-01', 'zone-a-uuid-placeholder-1234', 'P.101', 3500000, 25, 'occupied', '["Điều hòa", "Bình nóng lạnh", "Tủ quần áo", "Giường đệm", "Kệ bếp"]'),
('room-102-uuid-placeholder-02', 'zone-a-uuid-placeholder-1234', 'P.102', 3500000, 25, 'occupied', '["Điều hòa", "Bình nóng lạnh", "Tủ quần áo", "Giường đệm"]'),
('room-103-uuid-placeholder-03', 'zone-a-uuid-placeholder-1234', 'P.103', 3600000, 26, 'available', '["Điều hòa", "Bình nóng lạnh", "Tủ quần áo", "Giường đệm", "Ban công"]'),
('room-104-uuid-placeholder-04', 'zone-a-uuid-placeholder-1234', 'P.104', 3500000, 25, 'occupied', '["Điều hòa", "Bình nóng lạnh", "Tủ quần áo", "Giường đệm"]');

INSERT INTO tenants (id, full_name, phone, id_card, id_card_date, id_card_place, hometown, occupation) VALUES
('tenant-a-uuid-placeholder-01', 'Nguyễn Văn A', '0912 345 678', '012345678901', '2021-05-15', 'Cục CSQLHC về trật tự xã hội', 'Hải Phòng', 'Kỹ sư phần mềm');

INSERT INTO contracts (id, room_id, tenant_id, start_date, end_date, deposit, status) VALUES
('contract-a-uuid-placeholder-01', 'room-101-uuid-placeholder-01', 'tenant-a-uuid-placeholder-01', '2023-01-10', '2024-01-10', 3500000, 'active');

INSERT INTO invoices (id, room_id, tenant_id, billing_month, electricity_prev, electricity_curr, electricity_price, water_prev, water_curr, water_price, internet_price, cleaning_price, base_rent, total_amount, payment_date, payment_method, status) VALUES
('invoice-a-uuid-placeholder-01', 'room-101-uuid-placeholder-01', 'tenant-a-uuid-placeholder-01', '2023-06', 1420, 1530, 3500, 245, 253, 15000, 100000, 50000, 3500000, 4155000, NULL, NULL, 'pending'),
('invoice-a-uuid-placeholder-02', 'room-101-uuid-placeholder-01', 'tenant-a-uuid-placeholder-01', '2023-05', 1310, 1420, 3500, 238, 245, 15000, 100000, 50000, 3500000, 4140000, '2023-05-05', 'transfer', 'paid');
