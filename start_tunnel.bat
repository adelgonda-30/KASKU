@echo off
title KasKita Global Tunnel (SSH)
echo ==========================================
echo    KASKITA GLOBAL ACCESS (DIRECT LINK)
echo ==========================================
echo.
echo Sedang menyiapkan akses internet publik...
echo Mohon tunggu sampai alamat "https://...lhr.life" atau "...lhr.proxy.rlwy.net" muncul.
echo.
echo [PENTING] Jika muncul pertanyaan "Are you sure you want to continue connecting (yes/no/[fingerprint])?", 
echo ketik "yes" lalu tekan Enter.
echo.

start "Tunnel: Web (Port 3000)" cmd /k "ssh -R 80:localhost:3000 nokey@localhost.run"
timeout /t 5 >nul
start "Tunnel: API (Port 8080)" cmd /k "ssh -R 80:localhost:8080 nokey@localhost.run"

echo.
echo ==========================================
echo JANGAN TUTUP jendela hitam yang baru saja muncul!
echo Tunggu sampai muncul alamat "https://...lhr.life" 
echo lalu berikan alamat tersebut ke saya.
echo ==========================================
pause
