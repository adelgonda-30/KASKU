const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const DB_NAME = process.env.DB_NAME || 'kaskita';

async function cleanDatabase() {
    let connection;
    try {
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || '127.0.0.1',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: DB_NAME
        });

        console.log('Cleaning transaction history...');
        await connection.query('SET FOREIGN_KEY_CHECKS = 0');
        await connection.query('TRUNCATE TABLE transactions');
        await connection.query('TRUNCATE TABLE audit_logs');
        await connection.query('SET FOREIGN_KEY_CHECKS = 1');

        console.log('Resetting wallet balance...');
        await connection.query('UPDATE wallets SET balance = 0.00');

        console.log('Database cleaned successfully!');
        process.exit(0);

    } catch (err) {
        console.error('Clean failed:', err);
        process.exit(1);
    } finally {
        if (connection) await connection.end();
    }
}

cleanDatabase();
