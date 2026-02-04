const db = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const secretKey = process.env.JWT_SECRET || 'kasku_secret_key_123';

exports.register = async (req, res) => {
    try {
        let { username, password, full_name, role } = req.body;
        username = username ? username.trim() : '';

        // Default role is MEMBER if not specified
        const userRole = role === 'ADMIN' ? 'ADMIN' : 'MEMBER';

        // Check if user exists
        const [rows] = await db.execute('SELECT id FROM users WHERE username = ?', [username]);
        if (rows.length > 0) {
            return res.status(400).json({ message: 'Username already exists' });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Insert user
        await db.execute(
            'INSERT INTO users (username, password, full_name, role) VALUES (?, ?, ?, ?)',
            [username, hashedPassword, full_name, userRole]
        );

        res.status(201).json({ message: 'User registered successfully' });
    } catch (error) {
        console.error('--- REGISTRATION ERROR ---');
        console.error(error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
};

exports.login = async (req, res) => {
    try {
        let { username, password, login_role } = req.body;
        console.log('--- LOGIN ATTEMPT ---');
        console.log('Raw Body:', req.body);

        username = username ? username.trim() : '';

        // Default login role if not provided
        login_role = login_role || 'ADMIN';

        const [rows] = await db.execute('SELECT * FROM users WHERE username = ?', [username]);
        if (rows.length === 0) {
            console.log('Login failed: User not found -', username);
            return res.status(401).json({ message: 'User tidak ditemukan' });
        }

        const user = rows[0];
        console.log('User found in DB:', { id: user.id, username: user.username, role: user.role, is_deleted: user.is_deleted });

        // Check if user is soft deleted
        if (user.is_deleted) {
            console.log('Login failed: User Account is Deleted -', username);
            return res.status(403).json({ message: 'Akun Anda telah dinonaktifkan. Silakan hubungi admin.' });
        }

        let isMatch = false;

        // Validasi password untuk semua role (Admin & Member)
        if (user.role === login_role) {
            console.log('Role match, comparing password...');
            isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                console.log('Login failed: Invalid password for', username);
                return res.status(401).json({ message: 'Kata sandi salah' });
            }
        } else {
            console.log('Role mismatch: DB role', user.role, 'vs login role', login_role);
            return res.status(401).json({ message: `Role tidak sesuai (Anda mencoba login sebagai ${login_role}, tapi akun ini adalah ${user.role})` });
        }

        console.log('Login successful for', username);

        // Generate Token
        const token = jwt.sign(
            { id: user.id, username: user.username, role: user.role },
            secretKey,
            { expiresIn: '24h' }
        );

        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                username: user.username,
                full_name: user.full_name,
                role: user.role
            }
        });
    } catch (error) {
        console.error('Login Error:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
};

exports.getAllUsers = async (req, res) => {
    try {
        const [rows] = await db.execute('SELECT id, username, full_name, role, created_at FROM users WHERE is_deleted = 0');
        res.json(rows);
    } catch (error) {
        console.error('Get All Users Error:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const { id } = req.params;
        const { full_name, password } = req.body;

        // Safety check: ensure token user ID matches param ID OR is admin
        if (req.user.id != id && req.user.role !== 'ADMIN') {
            return res.status(403).json({ message: 'Unauthorized' });
        }

        let query = 'UPDATE users SET full_name = ?';
        let params = [full_name];

        if (password) {
            const hashedPassword = await bcrypt.hash(password, 10);
            query += ', password = ?';
            params.push(hashedPassword);
        }

        query += ' WHERE id = ?';
        params.push(id);

        await db.execute(query, params);
        res.json({ message: 'Profile updated successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
};

exports.deleteUser = async (req, res) => {
    try {
        const { id } = req.params;

        // Safety check: Only Admin can delete
        if (req.user.role !== 'ADMIN') {
            return res.status(403).json({ message: 'Only Admin can delete members' });
        }

        // Prevent admin from deleting themselves (optional but safer)
        if (req.user.id == id) {
            return res.status(400).json({ message: 'Administrator cannot delete their own account' });
        }

        // Check for permanent delete flag
        const { reason, permanent } = req.body;

        if (permanent === true) {
            // HARD DELETE (Cascade with Balance Revert)
            console.log(`PERMANENT DELETE REQUEST for User ID: ${id}`);

            // 1. Calculate Balance Impact for CONFIRMED transactions
            const [summary] = await db.execute(`
                SELECT 
                    SUM(CASE WHEN type = 'INCOME' AND status = 'CONFIRMED' THEN amount ELSE 0 END) as total_income,
                    SUM(CASE WHEN type = 'EXPENSE' AND status = 'CONFIRMED' THEN amount ELSE 0 END) as total_expense
                FROM transactions WHERE user_id = ?
            `, [id]);

            const totalIncome = parseFloat(summary[0].total_income || 0);
            const totalExpense = parseFloat(summary[0].total_expense || 0);
            const netImpact = totalIncome - totalExpense;

            // 2. Revert Wallet Balance
            if (netImpact !== 0) {
                // If netImpact is positive (user gave money), we SUBTRACT it from balance upon deletion.
                // If netImpact is negative (user spent money), we ADD it back (subtracting a negative).
                await db.execute('UPDATE wallets SET balance = balance - ? WHERE id = 1', [netImpact]);
                console.log(`Wallet Balance Reverted by ${netImpact}`);
            }

            // 3. Delete transactions
            await db.execute('DELETE FROM transactions WHERE user_id = ?', [id]);

            // 4. Delete audit logs
            await db.execute('DELETE FROM audit_logs WHERE user_id = ?', [id]);

            // 5. Delete user
            await db.execute('DELETE FROM users WHERE id = ?', [id]);

            return res.json({ message: 'User and all related data deleted. Wallet balance has been adjusted.' });
        }

        // Soft delete logic (Default)
        const deleteReason = reason || 'No reason provided';

        await db.execute(
            'UPDATE users SET is_deleted = 1, deletion_reason = ? WHERE id = ?',
            [deleteReason, id]
        );
        res.json({ message: 'User deactivated (soft deleted) successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
};
