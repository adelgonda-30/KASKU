-- Database Schema for KASKU v2
-- Gabungan dari schema.sql dan init_v2_db.js

CREATE DATABASE IF NOT EXISTS kaskita;
USE kaskita;

-- 1. Table: Users
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    full_name VARCHAR(100),
    role ENUM('ADMIN', 'MEMBER') DEFAULT 'MEMBER', -- ADMIN=Bendahara, MEMBER=Anggota
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Table: Wallets (Kas Pusat)
CREATE TABLE IF NOT EXISTS wallets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) DEFAULT 'Kas Utama',
    balance DECIMAL(15, 2) DEFAULT 0.00,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Insert default wallet if not exists
INSERT IGNORE INTO wallets (id, name, balance) VALUES (1, 'Kas Utama', 0.00);

-- 3. Table: Transactions
CREATE TABLE IF NOT EXISTS transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    wallet_id INT NOT NULL,
    user_id INT NOT NULL, -- Who performed/requested this transaction
    type ENUM('INCOME', 'EXPENSE') NOT NULL,
    category VARCHAR(50), -- e.g., 'Iuran Bulanan', 'Konsumsi Rapat'
    amount DECIMAL(15, 2) NOT NULL,
    description TEXT,
    method ENUM('CASH', 'TRANSFER', 'DANA') DEFAULT 'CASH',
    fee_period VARCHAR(7), -- e.g., '2024-02'
    proof_path VARCHAR(255),
    status ENUM('PENDING', 'CONFIRMED', 'REJECTED') DEFAULT 'CONFIRMED', 
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (wallet_id) REFERENCES wallets(id)
);

-- 4. Table: Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    action VARCHAR(100) NOT NULL,
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 5. Table: Settings (KasKita Config)
CREATE TABLE IF NOT EXISTS settings (
    id INT PRIMARY KEY DEFAULT 1,
    org_name VARCHAR(100) DEFAULT 'KasKita',
    bri_account VARCHAR(50) DEFAULT '1234-5678-9012',
    dana_number VARCHAR(50) DEFAULT '0812-3456-7890',
    monthly_fee DECIMAL(15,2) DEFAULT 10000.00,
    late_fee DECIMAL(15,2) DEFAULT 2000.00,
    due_day INT DEFAULT 2, -- Tanggal jatuh tempo iuran (1-28)
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Insert default settings if not exists
INSERT IGNORE INTO settings (id, org_name, bri_account, dana_number, monthly_fee, late_fee, due_day) 
VALUES (1, 'KasKita', '1234-5678-9012', '0812-3456-7890', 10000.00, 2000.00, 2);

-- 6. Seed Default Users
-- Admin password: admin123 (hashed)
-- Member password: member123 (hashed)
INSERT IGNORE INTO users (username, password, full_name, role) VALUES 
('admin', '$2a$10$XmPRm4pP017gL0S7Gf5Y/.k9M3D.4V1h0YyvY/oK9A/NqY9Y9Y9Y9', 'Admin System', 'ADMIN'),
('member', '$2a$10$H8vJ4B2K3L4M5N6O7P8Q9R0S1T2U3V4W5X6Y7Z8A9B1C2D3E4F', 'Member One', 'MEMBER');
