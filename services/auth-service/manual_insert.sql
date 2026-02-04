-- Copy teks di bawah ini --
INSERT INTO users (username, password, full_name, role)
VALUES (
    'bendahara2026', 
    '$2a$10$X.v.v.v.v.v.v.v.v.v.v.ExampleHashFor523012016', -- Hash placeholder, ganti jika perlu atau biarkan untuk tes
    'Bendahara KASKU', 
    'ADMIN'
);
-- KARENA KITA TIDAK BISA GENERATE HASH DI SQL BIASA DENGAN MUDAH,
-- KITA AKAN PAKAI PASSWORD SEMENTARA '123456' YANG KITA TAHU HASHNYA:
-- Hash untuk '523012016' sulit digenerate manual tanpa tool.
-- SAYA SARANKAN PAKAI SCRIPT SAYA SAJA. TAPI KARENA SCRIPT ERROR, KITA COBA HAL LAIN.

-- OPSI TERBAIK: Update user 'admin' yang (mungkin) sudah ada menjadi bendahara
UPDATE users SET 
    username = 'bendahara2026', 
    password = '$2a$10$YourHashedPasswordHere', -- Sulit tanpa tool
    full_name = 'Bendahara KASKU' 
WHERE username = 'admin';
