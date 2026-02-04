const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');

dotenv.config();

const DB_NAME = process.env.DB_NAME || 'kaskita';

async function initNewDatabase() {
    let connection;
    try {
        console.log('Connecting to MySQL server...');
        connection = await mysql.createConnection({
            host: '127.0.0.1',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            multipleStatements: true
        });

        console.log(`Creating database ${DB_NAME}...`);
        await connection.query(`CREATE DATABASE IF NOT EXISTS ${DB_NAME}`);
        await connection.query(`USE ${DB_NAME}`);

        console.log('Creating tables...');
        const queries = [
            `CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                username VARCHAR(50) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                full_name VARCHAR(100),
                role ENUM('ADMIN', 'MEMBER') DEFAULT 'MEMBER',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )`,
            `CREATE TABLE IF NOT EXISTS wallets (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(50) DEFAULT 'Kas Utama',
                balance DECIMAL(15, 2) DEFAULT 0.00,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )`,
            `INSERT IGNORE INTO wallets (id, name, balance) VALUES (1, 'Kas Utama', 0.00)`,
            `CREATE TABLE IF NOT EXISTS transactions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                wallet_id INT NOT NULL,
                user_id INT NOT NULL,
                type ENUM('INCOME', 'EXPENSE') NOT NULL,
                category VARCHAR(50), 
                amount DECIMAL(15, 2) NOT NULL,
                description TEXT,
                method ENUM('CASH', 'TRANSFER', 'DANA') DEFAULT 'CASH',
                fee_period VARCHAR(7),
                proof_path VARCHAR(255),
                status ENUM('PENDING', 'CONFIRMED', 'REJECTED') DEFAULT 'CONFIRMED', 
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id),
                FOREIGN KEY (wallet_id) REFERENCES wallets(id)
            )`,
            `CREATE TABLE IF NOT EXISTS audit_logs (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                action VARCHAR(100) NOT NULL,
                details TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )`,
            `CREATE TABLE IF NOT EXISTS settings (
                id INT PRIMARY KEY DEFAULT 1,
                org_name VARCHAR(100) DEFAULT 'KasKita',
                bri_account VARCHAR(50) DEFAULT '1234-5678-9012',
                dana_number VARCHAR(50) DEFAULT '0812-3456-7890',
                monthly_fee DECIMAL(15,2) DEFAULT 10000.00,
                late_fee DECIMAL(15,2) DEFAULT 2000.00,
                due_day INT DEFAULT 2,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )`,
            `INSERT IGNORE INTO settings (id, org_name, bri_account, dana_number, monthly_fee, late_fee, due_day) 
            VALUES (1, 'KasKita', '1234-5678-9012', '0812-3456-7890', 10000.00, 1000.00, 2)`
        ];

        for (const query of queries) {
            await connection.query(query);
        }
        console.log('Schema applied.');

        console.log('Checking for existing users...');
        const [users] = await connection.query('SELECT count(*) as count FROM users');

        if (users[0].count === 0) {
            console.log('Seeding default users...');
            const adminPass = await bcrypt.hash('admin123', 10);
            const memberPass = await bcrypt.hash('member123', 10);

            await connection.execute(`
                INSERT INTO users (username, password, full_name, role) VALUES 
                (?, ?, ?, ?),
                (?, ?, ?, ?)
            `, ['admin', adminPass, 'Admin System', 'ADMIN', 'member', memberPass, 'Member One', 'MEMBER']);
            console.log('Seeding complete.');
        } else {
            console.log('Users already exist, skipping seed.');
        }

        console.log(`Database ${DB_NAME} initialized successfully!`);
        process.exit(0);

    } catch (err) {
        console.error('Init failed:', err);
        process.exit(1);
    } finally {
        if (connection) await connection.end();
    }
}

initNewDatabase();
