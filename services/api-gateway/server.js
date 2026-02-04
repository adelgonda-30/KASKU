const express = require('express');
const cors = require('cors');
const { createProxyMiddleware } = require('http-proxy-middleware');
const morgan = require('morgan');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8080;

// Middleware
app.use(cors());
app.use(morgan('dev')); // Logging

// Simple health check
app.get('/', (req, res) => {
    res.send('API Gateway is running');
});

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';
const WALLET_SERVICE_URL = process.env.WALLET_SERVICE_URL || 'http://localhost:3002';
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3003';

// Proxy Rules
// Routes to Auth Service
app.use('/auth', createProxyMiddleware({
    target: AUTH_SERVICE_URL,
    changeOrigin: true,
    pathRewrite: { '^/auth': '' },
    onProxyReq: (proxyReq, req, res) => {
        console.log(`[Proxy] forward to Auth: ${req.method} ${req.url} -> ${AUTH_SERVICE_URL}${req.url.replace('/auth', '')}`);
    }
}));

// Routes to Notification Service
app.use('/api/notifications', createProxyMiddleware({
    target: NOTIFICATION_SERVICE_URL,
    changeOrigin: true,
    pathRewrite: { '^/api/notifications': '/notifications' },
    onProxyReq: (proxyReq, req, res) => {
        console.log(`[Proxy] forward to Notifications: ${req.method} ${req.url} -> ${NOTIFICATION_SERVICE_URL}/notifications`);
    }
}));

// Routes to Wallet Service
app.use('/wallet', createProxyMiddleware({
    target: WALLET_SERVICE_URL,
    changeOrigin: true,
    pathRewrite: { '^/wallet': '' },
    onProxyReq: (proxyReq, req, res) => {
        console.log(`[Proxy] forward to Wallet: ${req.method} ${req.url} -> ${WALLET_SERVICE_URL}${req.url.replace('/wallet', '')}`);
    }
}));

app.use('/transactions', createProxyMiddleware({
    target: WALLET_SERVICE_URL,
    changeOrigin: true
}));

app.use('/stats', createProxyMiddleware({
    target: WALLET_SERVICE_URL,
    changeOrigin: true
}));

app.use('/expenses', createProxyMiddleware({
    target: WALLET_SERVICE_URL,
    changeOrigin: true
}));

app.use('/settings', createProxyMiddleware({
    target: WALLET_SERVICE_URL,
    changeOrigin: true
}));

app.use('/summary', createProxyMiddleware({
    target: WALLET_SERVICE_URL,
    changeOrigin: true
}));

app.use('/uploads', createProxyMiddleware({
    target: WALLET_SERVICE_URL,
    changeOrigin: true
}));

app.listen(PORT, () => {
    console.log(`API Gateway running on port ${PORT}`);
});
