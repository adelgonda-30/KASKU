# KASKU System Diagrams

Dokumen ini berisi diagram arsitektur sistem untuk aplikasi **KASKU**, yang mencakup Use Case Diagram, Sequence Diagram, dan Entity Relationship Diagram (ERD).

## 1. Use Case Diagram

Diagram ini menggambarkan interaksi antara aktor (Admin & Member) dengan fitur-fitur utama di aplikasi KASKU.

```mermaid
graph TD
    subgraph "KASKU System"
        UC1(Login & Authentikasi)
        UC2(Manajemen User)
        UC3(Lihat Dashboard & Statistik)
        UC4(Input Pemasukan)
        UC5(Input Pengeluaran)
        UC6(Konfirmasi/Reject Transaksi)
        UC7(Upload Bukti Pembayaran)
        UC8(Lihat Riwayat Transaksi)
        UC9(Update Pengaturan Kas)
    end

    Admin["Admin (Bendahara)"]
    Member["Member (Anggota)"]

    Admin --> UC1
    Admin --> UC2
    Admin --> UC3
    Admin --> UC4
    Admin --> UC5
    Admin --> UC6
    Admin --> UC8
    Admin --> UC9

    Member --> UC1
    Member --> UC3
    Member --> UC4
    Member --> UC7
    Member --> UC8
```

> [!NOTE]
> Member hanya dapat menginput pemasukan (Iuran) dengan status awal **PENDING**, yang kemudian harus dikonfirmasi oleh Admin atau divalidasi dengan bukti pembayaran.

---

## 2. Sequence Diagram: Proses Pembayaran Iuran

Diagram ini menunjukkan alur pembayaran iuran oleh Member hingga dikonfirmasi oleh sistem/Admin.

```mermaid
sequenceDiagram
    autonumber
    actor Member
    participant Frontend
    participant Gateway
    participant Wallet_Service
    participant Database

    Member->>Frontend: Pilih Periode Iuran & Klik Bayar
    Frontend->>Gateway: POST /api/wallet/pay-fee (Token JWT)
    Gateway->>Wallet_Service: Forward Request
    Wallet_Service->>Database: INSERT Transaction (Status: PENDING)
    Database-->>Wallet_Service: Success
    Wallet_Service-->>Frontend: Transaction Created

    Member->>Frontend: Upload Bukti Transfer
    Frontend->>Wallet_Service: POST /api/wallet/upload-proof/:id
    Wallet_Service->>Database: UPDATE Transaction (proof_path)
    Database-->>Wallet_Service: Success
    Wallet_Service-->>Frontend: Proof Uploaded

    Member->>Frontend: Klik Konfirmasi Pembayaran
    Frontend->>Wallet_Service: POST /api/wallet/confirm/:id (action: CONFIRM)
    Wallet_Service->>Database: Verify Proof & Ownership
    Wallet_Service->>Database: START Transaction
    Wallet_Service->>Database: UPDATE Transaction status = 'CONFIRMED'
    Wallet_Service->>Database: UPDATE Wallets balance += amount
    Wallet_Service->>Database: INSERT Audit Log
    Wallet_Service->>Database: COMMIT
    Database-->>Wallet_Service: Success
    Wallet_Service-->>Frontend: Transaction Confirmed
    Frontend-->>Member: Notifikasi Berhasil
```

---

## 3. Entity Relationship Diagram (ERD)

Diagram ini menunjukkan struktur database `kasku_v2` dan hubungan antar tabel.

```mermaid
erDiagram
    USERS ||--o{ TRANSACTIONS : "performs"
    USERS ||--o{ AUDIT_LOGS : "logs"
    WALLETS ||--o{ TRANSACTIONS : "contains"

    USERS {
        int id PK
        string username
        string password
        string full_name
        enum role "ADMIN, MEMBER"
        timestamp created_at
    }

    WALLETS {
        int id PK
        string name
        decimal balance
        timestamp updated_at
    }

    TRANSACTIONS {
        int id PK
        int wallet_id FK
        int user_id FK
        enum type "INCOME, EXPENSE"
        string category
        decimal amount
        text description
        enum status "PENDING, CONFIRMED, REJECTED"
        string fee_period
        string proof_path
        string method
        timestamp created_at
    }

    AUDIT_LOGS {
        int id PK
        int user_id FK
        string action
        text details
        timestamp created_at
    }

    SETTINGS {
        int id PK
        string org_name
        string bri_account
        string dana_number
        decimal monthly_fee
        decimal late_fee
        timestamp updated_at
    }
```
