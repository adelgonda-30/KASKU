const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const walletController = require('./controllers/walletController');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Create uploads directory if not exists
const uploadDir = 'uploads/';
if (!fs.existsSync(uploadDir)){
    fs.mkdirSync(uploadDir);
}

// Multer Storage Configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'proof-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
// Public or Protected logic is handled inside controller middleware
const auth = walletController.authenticateToken;

app.get('/summary', auth, walletController.getWalletSummary);
app.get('/stats', auth, walletController.getDashboardStats); // Endpoint Baru
app.get('/expenses', auth, walletController.getOrganizationExpenses); // Organization expenses
app.get('/my-fees', auth, walletController.getMyFeeHistory); // Fee history
app.post('/pay-fee', auth, walletController.payMonthlyFee); // Pay monthly fee
app.get('/transactions', walletController.authenticateToken, walletController.getTransactions);
app.post('/transactions', walletController.authenticateToken, walletController.addTransaction);
app.patch('/transactions/:id', walletController.authenticateToken, walletController.updateTransaction);
app.delete('/transactions/:id', walletController.authenticateToken, walletController.deleteTransaction);
app.post('/transactions/:id/upload-proof', walletController.authenticateToken, upload.single('proof'), walletController.uploadProof); 
app.patch('/transactions/:id/confirm', walletController.authenticateToken, walletController.confirmTransaction);



// Settings
app.get('/settings', walletController.authenticateToken, walletController.getSettings);
app.patch('/settings', walletController.authenticateToken, walletController.updateSettings);

app.get('/', (req, res) => {
    res.send('Wallet Service is running');
});

app.listen(PORT, () => {
    console.log(`Wallet Service running on port ${PORT}`);
});
