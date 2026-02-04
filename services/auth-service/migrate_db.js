const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const DB_NAME = process.env.DB_NAME || 'kaskita';

async function migrate() {
    let connection;
    try {
        console.log('Connecting to database ' + DB_NAME + '...');
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || '127.0.0.1',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: DB_NAME
        });

        console.log('Checking columns in transactions table...');
        const [columns] = await connection.query('SHOW COLUMNS FROM transactions');
        const columnNames = columns.map(c => c.Field);

        if (!columnNames.includes('method')) {
            console.log('Adding column: method');
            await connection.query("ALTER TABLE transactions ADD COLUMN method ENUM('CASH', 'TRANSFER', 'DANA') DEFAULT 'CASH' AFTER description");
        }
        if (!columnNames.includes('fee_period')) {
            console.log('Adding column: fee_period');
            await connection.query("ALTER TABLE transactions ADD COLUMN fee_period VARCHAR(7) AFTER method");
        }
        if (!columnNames.includes('proof_path')) {
            console.log('Adding column: proof_path');
            await connection.query("ALTER TABLE transactions ADD COLUMN proof_path VARCHAR(255) AFTER fee_period");
        }
        const [settingsColumns] = await connection.query('SHOW COLUMNS FROM settings');
        const settingsColumnNames = settingsColumns.map(c => c.Field);
        if (!settingsColumnNames.includes('due_day')) {
            console.log('Adding column: due_day to settings');
            await connection.query("ALTER TABLE settings ADD COLUMN due_day INT DEFAULT 2 AFTER late_fee");
        }

        console.log('Checking columns in users table...');
        const [userColumns] = await connection.query('SHOW COLUMNS FROM users');
        const userColumnNames = userColumns.map(c => c.Field);

        if (!userColumnNames.includes('is_deleted')) {
            console.log('Adding column: is_deleted');
            await connection.query("ALTER TABLE users ADD COLUMN is_deleted BOOLEAN DEFAULT 0 AFTER role");
        }
        if (!userColumnNames.includes('deletion_reason')) {
            console.log('Adding column: deletion_reason');
            await connection.query("ALTER TABLE users ADD COLUMN deletion_reason TEXT AFTER is_deleted");
        }

        console.log('Migration completed successfully!');
        process.exit(0);

    } catch (err) {
        console.error('Migration failed:', err);
        process.exit(1);
    } finally {
        if (connection) await connection.end();
    }
}

migrate();
