const mysql = require('mysql2');
const dotenv = require('dotenv');

dotenv.config();

console.log('Initializing DB Pool (TCP 127.0.0.1)...');
const pool = mysql.createPool({
    host: '127.0.0.1', 
    port: 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'kasku_v2',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 30000 
});

module.exports = pool.promise();
