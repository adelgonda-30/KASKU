@echo off
echo Menghentikan semua proses KASKU...
taskkill /F /IM node.exe
echo.
echo Semua service telah dimatikan. Port sudah bersih.
echo Silakan jalankan start_all.bat kembali.
pause
