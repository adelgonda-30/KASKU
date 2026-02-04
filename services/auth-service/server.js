const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const authController = require('./controllers/authController');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Basic auth middleware
const secretKey = process.env.JWT_SECRET || 'kasku_secret_key_123';
const jwt = require('jsonwebtoken');
const auth = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.sendStatus(401);
    jwt.verify(token, secretKey, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

// Routes
app.post('/register', authController.register);
app.post('/login', authController.login);
app.get('/users', auth, authController.getAllUsers);
app.delete('/users/:id', auth, authController.deleteUser);
app.patch('/profile/:id', auth, authController.updateProfile);

app.get('/', (req, res) => {
    res.send('Auth Service is running');
});

app.listen(PORT, () => {
    console.log(`Auth Service running on port ${PORT}`);
});
