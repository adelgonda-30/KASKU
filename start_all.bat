@echo off
title KASKU Launcher
echo ==========================================
echo   KASKU MICROSERVICES LAUNCHER (NO DOCKER)
echo ==========================================
echo.
echo Pastikan XAMPP/MySQL sudah berjalan!
echo.
echo [AUTO-FIX] Membersihkan port yang nyangkut...
taskkill /F /IM node.exe >nul 2>&1
timeout /t 2 >nul
echo Siap dijalankan!

start "Auth Service" cmd /k "cd services/auth-service && npm start"
start "Wallet Service" cmd /k "cd services/wallet-service && npm start"
start "Notification Service" cmd /k "cd services/notification-service && npm start"
start "API Gateway" cmd /k "cd services/api-gateway && npm start"
start "Web Client" cmd /k "cd web-client && npm start"

echo Semua service sedang dijalankan di window baru.
echo Web Client (Lokal): http://localhost:3000
echo.
timeout /t 10 >nul
start http://localhost:3000
echo Tekan sembarang tombol untuk menutup launcher ini (Service TETAP JALAN di window lain).
pause
