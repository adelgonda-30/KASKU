const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3003;
const secretKey = process.env.JWT_SECRET || 'kasku_secret_key_123';

const db = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'kaskita'
});

app.use(cors());
app.use(express.json());

// Middleware verify token
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.sendStatus(401);
    jwt.verify(token, secretKey, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

app.get('/notifications', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const now = new Date();
        const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const today = now.getDate();

        // Ambil pengaturan jatuh tempo
        const [settingsRows] = await db.execute('SELECT due_day, org_name, monthly_fee FROM settings WHERE id = 1');
        const settings = settingsRows[0] || { due_day: 2, org_name: 'KasKita', monthly_fee: 10000 };

        // Cek apakah sudah bayar untuk bulan ini (PENDING atau CONFIRMED)
        const [rows] = await db.execute(
            'SELECT * FROM transactions WHERE user_id = ? AND category = "Iuran Wajib" AND fee_period = ? AND status IN ("PENDING", "CONFIRMED")',
            [userId, period]
        );

        if (rows.length === 0) {
            let message = `🔔 Halo ${req.user.full_name || req.user.username}, jangan lupa bayar iuran ${settings.org_name} bulan ini (Rp ${parseFloat(settings.monthly_fee).toLocaleString('id-ID')})!`;
            let type = 'REMINDER';

            if (today > settings.due_day) {
                const daysLate = today - settings.due_day;
                const perDayLateFee = parseFloat(settings.late_fee) || 1000;
                const denda = daysLate * perDayLateFee;
                message = `⚠️ TERLAMBAT: Iuran Anda sudah melewati jatuh tempo (${settings.due_day}). Denda saat ini: Rp ${denda.toLocaleString('id-ID')} (${daysLate} hari x ${perDayLateFee.toLocaleString('id-ID')}). Segera bayar ya!`;
                type = 'REMAIND_URGENT';
            } else {
                message += ` Jatuh tempo setiap tanggal ${settings.due_day}.`;
            }

            return res.json([{
                id: 1,
                message,
                type,
                date: now.toISOString()
            }]);
        }

        res.json([]); // Tidak ada notifikasi jika sudah bayar
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error fetching notifications' });
    }
});

app.listen(PORT, () => {
    console.log(`Notification Service running on port ${PORT}`);
});
