@echo off
title Installer Dependensi KASKU
echo ==========================================
echo   INSTALLER OTOMATIS DEPENDENSI NODE.JS
echo ==========================================
echo.
echo Sedang menginstall module... Mohon tunggu (bisa 2-5 menit tergantung internet).

echo [1/4] Install Web Client...
cd web-client && call npm install && cd ..

echo [2/4] Install API Gateway...
cd services/api-gateway && call npm install && cd ../..

echo [3/4] Install Auth Service...
cd services/auth-service && call npm install && cd ../..

echo [4/4] Install Wallet Service...
cd services/wallet-service && call npm install && cd ../..

echo.
echo Selesai! Semua library sudah terinstall.
echo Silakan jalankan start_all.bat sekarang.
pause
