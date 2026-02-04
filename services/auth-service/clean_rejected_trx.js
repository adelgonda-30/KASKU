const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
dotenv.config();

const DB_NAME = process.env.DB_NAME || 'kaskita';

async function clean() {
    let connection;
    try {
        console.log('Connecting to database ' + DB_NAME + '...');
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || '127.0.0.1',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: DB_NAME
        });

        console.log('Deleting transactions with status REJECTED...');
        const [result] = await connection.execute("DELETE FROM transactions WHERE status = 'REJECTED'");
        console.log(`Deleted ${result.affectedRows} rejected transactions.`);

        process.exit(0);
    } catch (err) {
        console.error('Cleanup failed:', err);
        process.exit(1);
    } finally {
        if (connection) await connection.end();
    }
}

clean();
