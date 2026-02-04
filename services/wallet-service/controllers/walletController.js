const db = require('../config/database');

// Middleware to verify JWT and attach user to req
// In a real microservice, this might be done by a Gateway or Shared Lib, 
// here we duplicate the verification for simplicity or check token validity.
const jwt = require('jsonwebtoken');
const secretKey = process.env.JWT_SECRET || 'kasku_secret_key_123';

exports.authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.sendStatus(401);

    jwt.verify(token, secretKey, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

exports.getWalletSummary = async (req, res) => {
    try {
        // Get Main Wallet (ID 1)
        const [walletRows] = await db.execute('SELECT * FROM wallets WHERE id = 1');
        const wallet = walletRows[0];

        // Get Total Income & Expense (Confirmed only)
        const [summaryRows] = await db.execute(`
            SELECT 
                SUM(CASE WHEN type = 'INCOME' AND status = 'CONFIRMED' THEN amount ELSE 0 END) as total_income,
                SUM(CASE WHEN type = 'EXPENSE' AND status = 'CONFIRMED' THEN amount ELSE 0 END) as total_expense
            FROM transactions 
            WHERE wallet_id = 1
        `);
        const summary = summaryRows[0];

        res.json({
            balance: wallet.balance,
            total_income: summary.total_income || 0,
            total_expense: summary.total_expense || 0
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.addTransaction = async (req, res) => {
    let connection;
    try {
        const { type, amount, category, description, method, fee_period, created_at } = req.body;
        const user = req.user; // From JWT
        const walletId = 1; // Default Main Wallet

        // Logic Status
        let status = 'CONFIRMED';

        // Rule: If Member adds Income -> PENDING
        if (user.role === 'MEMBER' && type === 'INCOME') {
            status = 'PENDING';
        }
        // Rule: If Member tries to add Expense -> FORBIDDEN (Only Admin can spend)
        if (user.role === 'MEMBER' && type === 'EXPENSE') {
            return res.status(403).json({ message: 'Only Admin can input expenses' });
        }

        const finalDescription = method && method !== 'CASH' ? `[${method}] ${description}` : description;

        connection = await db.getConnection();
        await connection.beginTransaction();

        // VALIDASI SALDO KETAT: Cek saldo jika pengeluaran
        if (type === 'EXPENSE') {
            const [walletRows] = await connection.execute('SELECT balance FROM wallets WHERE id = ? FOR UPDATE', [walletId]);
            const currentBalance = walletRows[0]?.balance || 0;
            if (amount > currentBalance) {
                await connection.rollback();
                return res.status(400).json({ message: 'Saldo tidak cukup. Pengeluaran harus pas dengan isi saldo.' });
            }
        }

        // TANGGAL KUSTOM: Gunakan created_at jika disediakan
        const queryInsert = created_at
            ? 'INSERT INTO transactions (wallet_id, user_id, type, amount, category, description, status, fee_period, method, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            : 'INSERT INTO transactions (wallet_id, user_id, type, amount, category, description, status, fee_period, method) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';

        const paramsInsert = [
            walletId,
            user.id,
            type,
            amount,
            category,
            finalDescription || '',
            status,
            fee_period || null,
            method || 'CASH'
        ];
        if (created_at) paramsInsert.push(created_at);

        await connection.execute(queryInsert, paramsInsert);

        // If CONFIRMED immediately (e.g. Admin input), update wallet balance
        if (status === 'CONFIRMED') {
            if (type === 'INCOME') {
                await connection.execute('UPDATE wallets SET balance = balance + ? WHERE id = ?', [amount, walletId]);
            } else {
                await connection.execute('UPDATE wallets SET balance = balance - ? WHERE id = ?', [amount, walletId]);
            }
        }

        // Audit Log
        const action = `ADD_TRANSACTION_${type}`;
        await connection.execute(
            'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
            [user.id, action, `Amount: ${amount}, Status: ${status}`]
        );

        await connection.commit();
        res.status(201).json({ message: 'Transaction created', status });

    } catch (error) {
        if (connection) await connection.rollback();
        console.error(error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.getTransactions = async (req, res) => {
    try {
        const { status, month } = req.query; // Tambah filter month
        const user = req.user;

        let query = `
            SELECT t.*, u.full_name as user_name 
            FROM transactions t 
            JOIN users u ON t.user_id = u.id 
            WHERE t.wallet_id = 1
        `;
        const params = [];

        // RESTRICTION: Members only see their own transactions, Admins see all
        if (user.role === 'MEMBER') {
            query += ' AND t.user_id = ?';
            params.push(user.id);
        }

        if (status) {
            query += ' AND t.status = ?';
            params.push(status);
        }

        // FILTER BULAN (Format: YYYY-MM)
        if (month) {
            query += " AND DATE_FORMAT(t.created_at, '%Y-%m') = ?";
            params.push(month);
        }

        query += ' ORDER BY t.created_at DESC';

        const [rows] = await db.execute(query, params);
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// New endpoint: Get organization expenses (read-only for all users)
exports.getOrganizationExpenses = async (req, res) => {
    const { month } = req.query; // Format: YYYY-MM
    try {
        let query = `
            SELECT t.*, u.full_name as user_name 
            FROM transactions t 
            JOIN users u ON t.user_id = u.id 
            WHERE t.wallet_id = 1 
            AND t.type = 'EXPENSE' 
            AND t.status = 'CONFIRMED'
        `;
        const params = [];

        if (month) {
            query += " AND DATE_FORMAT(t.created_at, '%Y-%m') = ?";
            params.push(month);
        }

        query += " ORDER BY t.created_at DESC";

        const [rows] = await db.execute(query, params);
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Get member's fee payment history
exports.getMyFeeHistory = async (req, res) => {
    try {
        const userId = req.user.id;

        // Get all fee transactions for this user
        const [feeTransactions] = await db.execute(
            `SELECT * FROM transactions 
             WHERE user_id = ? AND category = 'Iuran Wajib' 
             ORDER BY fee_period DESC, created_at DESC`,
            [userId]
        );

        // Get monthly fee setting
        const [settings] = await db.execute('SELECT monthly_fee FROM settings WHERE id = 1');
        const monthlyFee = settings[0]?.monthly_fee || 10000;

        // Generate last 6 months
        const history = [];
        const now = new Date();

        for (let i = 0; i < 6; i++) {
            const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const period = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

            // Find transaction for this period
            const trx = feeTransactions.find(t => t.fee_period === period);

            history.push({
                period,
                period_display: date.toLocaleString('id-ID', { month: 'long', year: 'numeric' }),
                amount: monthlyFee,
                status: trx ? trx.status : 'UNPAID',
                transaction: trx || null
            });
        }

        res.json(history);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Pay monthly fee
exports.payMonthlyFee = async (req, res) => {
    try {
        const { fee_period, method } = req.body;
        const userId = req.user.id;

        // Check if already paid for this period
        const [existing] = await db.execute(
            'SELECT * FROM transactions WHERE user_id = ? AND category = "Iuran Wajib" AND fee_period = ? AND status != "REJECTED"',
            [userId, fee_period]
        );

        if (existing.length > 0) {
            return res.status(400).json({ message: 'Iuran untuk periode ini sudah ada' });
        }

        // Get monthly fee amount and due day
        const [settingsRows] = await db.execute('SELECT monthly_fee, due_day FROM settings WHERE id = 1');
        const settings = settingsRows[0] || { monthly_fee: 10000, due_day: 2 };

        let amount = parseFloat(settings.monthly_fee);

        // HITUNG DENDA: 1000/hari jika melewati tanggal jatuh tempo
        const now = new Date();
        const today = now.getDate();
        const currentMonthPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

        let denda = 0;
        const perDayLateFee = parseFloat(settings.late_fee) || 1000;

        // Jika periode yang dibayar adalah bulan ini atau sebelumnya, dan sudah lewat due_day
        // Skenario 1: Bayar bulan ini tapi sudah lewat tanggal due_day
        if (fee_period === currentMonthPeriod && today > settings.due_day) {
            const daysLate = today - settings.due_day;
            denda = daysLate * perDayLateFee;
        }
        // Skenario 2: Bayar bulan lalu (fee_period < currentMonthPeriod)
        else if (fee_period < currentMonthPeriod) {
            const periodDate = new Date(fee_period + '-01');
            const dueDate = new Date(periodDate.getFullYear(), periodDate.getMonth(), settings.due_day);
            const diffTime = Math.abs(now - dueDate);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (now > dueDate) {
                denda = diffDays * perDayLateFee;
            }
        }

        amount += denda;

        const date = new Date(fee_period + '-01');
        const description = `Iuran Wajib - ${date.toLocaleString('id-ID', { month: 'long', year: 'numeric' })}${denda > 0 ? ` (Termasuk Denda: Rp ${denda})` : ''}`;

        const [result] = await db.execute(
            `INSERT INTO transactions (wallet_id, user_id, type, amount, category, description, method, fee_period, status) 
             VALUES (1, ?, 'INCOME', ?, 'Iuran Wajib', ?, ?, ?, 'PENDING')`,
            [userId, amount, description, method || 'CASH', fee_period]
        );

        res.json({
            message: `Transaksi iuran berhasil dibuat. ${denda > 0 ? `Kena denda Rp ${denda} karena melewati batas waktu.` : ''}`,
            transaction_id: result.insertId,
            denda
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};


exports.updateTransaction = async (req, res) => {
    try {
        if (req.user.role !== 'ADMIN') return res.status(403).json({ message: 'Admin access required' });

        const { id } = req.params;
        const { amount, category, description, type } = req.body;

        // Note: Updating confirmed transaction amount would need complex balance recalculation.
        // For simplicity, we only allow updating PENDING or non-amount fields easily,
        // but here we just implement a basic update.

        await db.execute(
            'UPDATE transactions SET amount = ?, category = ?, description = ?, type = ? WHERE id = ?',
            [amount, category, description, type, id]
        );

        res.json({ message: 'Transaction updated successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Error updating transaction', error: error.message });
    }
};

exports.deleteTransaction = async (req, res) => {
    try {
        if (req.user.role !== 'ADMIN') return res.status(403).json({ message: 'Admin access required' });

        const { id } = req.params;

        const [rows] = await db.execute('SELECT * FROM transactions WHERE id = ?', [id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Transaction not found' });

        const trx = rows[0];

        // REVERT BALANCE if transaction was CONFIRMED
        if (trx.status === 'CONFIRMED') {
            if (trx.type === 'INCOME') {
                // If we delete an INCOME, we must SUBTRACT the balance
                await db.execute('UPDATE wallets SET balance = balance - ? WHERE id = ?', [trx.amount, trx.wallet_id]);
            } else if (trx.type === 'EXPENSE') {
                // If we delete an EXPENSE, we must ADD BACK the balance
                await db.execute('UPDATE wallets SET balance = balance + ? WHERE id = ?', [trx.amount, trx.wallet_id]);
            }
        }

        await db.execute('DELETE FROM transactions WHERE id = ?', [id]);

        res.json({ message: 'Transaction deleted and balance adjusted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Error deleting transaction', error: error.message });
    }
};

exports.confirmTransaction = async (req, res) => {
    let connection;
    try {
        // Admin can confirm any transaction
        // Member can only confirm their OWN transaction IF proof is uploaded
        const isMemberSelfConfirm = req.user.role === 'MEMBER';

        if (isMemberSelfConfirm) {
            // Members can only self-confirm, not reject
            if (req.body.action === 'REJECT') {
                return res.status(403).json({ message: 'Members cannot reject transactions' });
            }
        } else if (req.user.role !== 'ADMIN') {
            return res.status(403).json({ message: 'Access denied' });
        }

        const { id } = req.params;
        const { action } = req.body; // 'CONFIRM' or 'REJECT'

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [rows] = await connection.execute('SELECT * FROM transactions WHERE id = ? FOR UPDATE', [id]);
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Transaction not found' });
        }

        const transaction = rows[0];

        // If member is self-confirming, check ownership and proof
        if (isMemberSelfConfirm) {
            if (transaction.user_id != req.user.id) {
                await connection.rollback();
                return res.status(403).json({ message: 'You can only confirm your own transactions' });
            }
            if (!transaction.proof_path) {
                await connection.rollback();
                return res.status(400).json({ message: 'Please upload payment proof before confirming' });
            }
        }

        if (transaction.status !== 'PENDING') {
            await connection.rollback();
            return res.status(400).json({ message: 'Transaction is not pending' });
        }

        if (action === 'CONFIRM') {
            // CEK SALDO LAGI SEBELUM KONFIRMASI (Jika Pengeluaran)
            if (transaction.type === 'EXPENSE') {
                const [walletRows] = await connection.execute('SELECT balance FROM wallets WHERE id = ? FOR UPDATE', [transaction.wallet_id]);
                if (transaction.amount > walletRows[0].balance) {
                    await connection.rollback();
                    return res.status(400).json({ message: 'Saldo tidak cukup untuk mengonfirmasi pengeluaran ini' });
                }
                await connection.execute('UPDATE wallets SET balance = balance - ? WHERE id = ?', [transaction.amount, transaction.wallet_id]);
            } else if (transaction.type === 'INCOME') {
                await connection.execute('UPDATE wallets SET balance = balance + ? WHERE id = ?', [transaction.amount, transaction.wallet_id]);
            }

            await connection.execute('UPDATE transactions SET status = "CONFIRMED" WHERE id = ?', [id]);

            // Audit
            await connection.execute(
                'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
                [req.user.id, 'CONFIRM_TRANSACTION', `Transaction ID: ${id}`]
            );

            await connection.commit();
            res.json({ message: 'Transaction confirmed' });

        } else if (action === 'REJECT') {
            // DELETE Permanently
            await connection.execute('DELETE FROM transactions WHERE id = ?', [id]);

            // Audit
            await connection.execute(
                'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
                [req.user.id, 'REJECT_DELETE_TRANSACTION', `Transaction ID: ${id} deleted (Rejected)`]
            );

            await connection.commit();
            res.json({ message: 'Transaction rejected and deleted successfully' });
        } else {
            await connection.rollback();
            res.status(400).json({ message: 'Invalid action' });
        }

    } catch (error) {
        if (connection) await connection.rollback();
        console.error(error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.getDashboardStats = async (req, res) => {
    try {
        const walletId = 1; // Default Main Wallet
        const { month } = req.query; // Format: YYYY-MM

        // 1. Transaksi Hari Ini
        const [todayRows] = await db.execute(`
            SELECT 
                COALESCE(SUM(CASE WHEN type = 'INCOME' THEN amount ELSE 0 END), 0) as income,
                COALESCE(SUM(CASE WHEN type = 'EXPENSE' THEN amount ELSE 0 END), 0) as expense,
                COUNT(*) as count
            FROM transactions 
            WHERE wallet_id = ? 
            AND status = 'CONFIRMED'
            AND DATE(created_at) = CURDATE()
        `, [walletId]);

        // 2. Statistik Bulanan
        let monthlyQuery = `
            SELECT 
                DATE_FORMAT(created_at, '%Y-%m') as month,
                COALESCE(SUM(CASE WHEN type = 'INCOME' THEN amount ELSE 0 END), 0) as income,
                COALESCE(SUM(CASE WHEN type = 'EXPENSE' THEN amount ELSE 0 END), 0) as expense
            FROM transactions 
            WHERE wallet_id = ? 
            AND status = 'CONFIRMED'
        `;
        const monthlyParams = [walletId];

        if (month) {
            monthlyQuery += " AND DATE_FORMAT(created_at, '%Y-%m') = ?";
            monthlyParams.push(month);
        } else {
            monthlyQuery += " AND created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)";
        }

        monthlyQuery += " GROUP BY DATE_FORMAT(created_at, '%Y-%m') ORDER BY month ASC";
        const [monthlyRows] = await db.execute(monthlyQuery, monthlyParams);

        // 3. Kategori Pengeluaran (Pie Chart)
        let categoryQuery = `
            SELECT 
                category,
                COALESCE(SUM(amount), 0) as total
            FROM transactions 
            WHERE wallet_id = ? 
            AND type = 'EXPENSE'
            AND status = 'CONFIRMED'
        `;
        const categoryParams = [walletId];

        if (month) {
            categoryQuery += " AND DATE_FORMAT(created_at, '%Y-%m') = ?";
            categoryParams.push(month);
        }

        categoryQuery += " GROUP BY category";
        const [categoryRows] = await db.execute(categoryQuery, categoryParams);

        // Ambil Saldo & Total Keseluruhan
        const [walletRows] = await db.execute('SELECT balance FROM wallets WHERE id = ?', [walletId]);

        let totalQuery = `
            SELECT 
                COALESCE(SUM(CASE WHEN type = 'INCOME' AND status = 'CONFIRMED' THEN amount ELSE 0 END), 0) as total_income,
                COALESCE(SUM(CASE WHEN type = 'EXPENSE' AND status = 'CONFIRMED' THEN amount ELSE 0 END), 0) as total_expense
            FROM transactions 
            WHERE wallet_id = ?
        `;
        const totalParams = [walletId];

        if (month) {
            totalQuery += " AND DATE_FORMAT(created_at, '%Y-%m') = ?";
            totalParams.push(month);
        }

        const [totalRows] = await db.execute(totalQuery, totalParams);

        res.json({
            balance: walletRows[0]?.balance || 0,
            totals: totalRows[0],
            today: todayRows[0],
            monthly: monthlyRows,
            categories: categoryRows
        });

    } catch (error) {
        console.error("Error getDashboardStats:", error);
        res.status(500).json({ message: 'Gagal mengambil data statistik' });
    }
};

// --- RECENTLY ADDED: SETTINGS CONTROLLERS ---

exports.getSettings = async (req, res) => {
    try {
        const [rows] = await db.execute('SELECT * FROM settings WHERE id = 1');
        res.json(rows[0] || { org_name: 'KasKita', bri_account: '-', dana_number: '-', monthly_fee: 10000, late_fee: 2000 });
    } catch (error) {
        res.status(500).json({ message: 'Error fetching settings', error: error.message });
    }
};

exports.updateSettings = async (req, res) => {
    try {
        if (req.user.role !== 'ADMIN') return res.status(403).json({ message: 'Admin access required' });

        const { org_name, bri_account, dana_number, monthly_fee, late_fee, due_day } = req.body;
        await db.execute(
            'UPDATE settings SET org_name = ?, bri_account = ?, dana_number = ?, monthly_fee = ?, late_fee = ?, due_day = ? WHERE id = 1',
            [org_name, bri_account, dana_number, monthly_fee, late_fee, due_day]
        );

        res.json({ message: 'Settings updated successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Error updating settings', error: error.message });
    }
};

exports.uploadProof = async (req, res) => {
    try {
        const { id } = req.params;
        if (!req.file) {
            return res.status(400).json({ message: 'Tidak ada file bukti yang diunggah' });
        }

        const proofPath = `/uploads/${req.file.filename}`;

        // Update transaction table
        const [result] = await db.execute(
            'UPDATE transactions SET proof_path = ? WHERE id = ? AND user_id = ?',
            [proofPath, id, req.user.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Transaksi tidak ditemukan atau bukan milik Anda' });
        }

        res.json({ message: 'Bukti pembayaran berhasil diunggah', proof_path: proofPath });
    } catch (error) {
        console.error('Upload Proof Error:', error);
        res.status(500).json({ message: 'Gagal mengunggah bukti: ' + error.message });
    }
};


