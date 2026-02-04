const API_URL = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:8080'
    : 'https://moody-apes-hammer.loca.lt'; // Fallback to tunnel if not on localhost
let token = localStorage.getItem('kasku_token');
let userRole = localStorage.getItem('kasku_role');
let userName = localStorage.getItem('kasku_name');
let lastFetchedTransactions = [];
let orgSettings = { org_name: 'KasKita', bri_account: '1234-5678-9012', dana_number: '0812-3456-7890' };

console.log("Script.js loaded!");


// DOM Elements
const loginView = document.getElementById('loginView');
const registerView = document.getElementById('registerView');
const dashboardView = document.getElementById('dashboardView');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');

// Tab Logic
let currentLoginRole = 'ADMIN';

function switchTab(role) {
    currentLoginRole = role;
    const tabAdmin = document.getElementById('tabAdmin');
    const tabMember = document.getElementById('tabMember');
    const labelUser = document.getElementById('labelUsername');
    const labelPass = document.getElementById('labelPassword');

    if (role === 'ADMIN') {
        tabAdmin.className = "w-1/2 py-2 text-center text-blue-600 border-b-2 border-blue-600 font-semibold focus:outline-none";
        tabMember.className = "w-1/2 py-2 text-center text-gray-500 font-medium focus:outline-none";

        labelUser.innerText = "Username";
        usernameInput.placeholder = "Masukkan username admin";

        labelPass.innerText = "Password";
        passwordInput.placeholder = "Masukkan password";
        passwordInput.type = "password";
    } else {
        tabAdmin.className = "w-1/2 py-2 text-center text-gray-500 font-medium focus:outline-none";
        tabMember.className = "w-1/2 py-2 text-center text-blue-600 border-b-2 border-blue-600 font-semibold focus:outline-none";

        labelUser.innerText = "NIM / Username";
        usernameInput.placeholder = "Masukkan NIM atau Username";

        labelPass.innerText = "Password";
        passwordInput.placeholder = "Masukkan password";
        passwordInput.type = "password";
    }
}

// Auto Login
if (token) {
    showDashboard();
    fetchSettings();
}

async function login() {
    console.log("Login clicked!");
    const username = usernameInput.value;
    const password = passwordInput.value;

    if (!username || !password) {
        Swal.fire('Error', 'Semua kolom wajib diisi!', 'error');
        return;
    }

    // Show loading state
    const btn = document.querySelector('button[onclick="login()"]');
    const originalText = btn.innerText;
    btn.innerText = "Loading...";
    btn.disabled = true;

    try {
        const payload = {
            username,
            password,
            login_role: currentLoginRole
        };

        console.log("Sending login request...", payload);
        const res = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        console.log("Response:", data);

        if (res.ok) {
            localStorage.setItem('kasku_token', data.token);
            localStorage.setItem('kasku_role', data.user.role);
            localStorage.setItem('kasku_name', data.user.full_name);
            token = data.token;
            userRole = data.user.role;
            userName = data.user.full_name;

            Swal.fire({
                icon: 'success',
                title: 'Login Berhasil',
                text: `Selamat datang, ${data.user.full_name} (${data.user.role})`,
                timer: 1500,
                showConfirmButton: false
            });
            showDashboard();
        } else {
            Swal.fire('Login Gagal', data.message || 'Cek username password', 'error');
        }
    } catch (err) {
        console.error("Login error:", err);
        Swal.fire('Error', 'Gagal terhubung ke server (Cek Console)', 'error');
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
}

function logout() {
    localStorage.clear();
    token = null;
    window.location.reload();
}

function showRegister() {
    loginView.classList.add('hidden');
    registerView.classList.remove('hidden');
}

function showLogin() {
    registerView.classList.add('hidden');
    loginView.classList.remove('hidden');
}

async function register() {
    const username = document.getElementById('reg_username').value;
    const full_name = document.getElementById('reg_full_name').value;
    const password = document.getElementById('reg_password').value;
    const role = document.getElementById('reg_role').value;

    if (!username || !full_name || !password) {
        Swal.fire('Error', 'Semua kolom wajib diisi!', 'error');
        return;
    }

    const btn = document.querySelector('button[onclick="register()"]');
    const originalText = btn.innerText;
    btn.innerText = "Loading...";
    btn.disabled = true;

    try {
        const payload = { username, full_name, password, role };
        const res = await fetch(`${API_URL}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (res.ok) {
            Swal.fire({
                icon: 'success',
                title: 'Registrasi Berhasil',
                text: 'Silakan login dengan akun baru Anda',
                timer: 2000,
                showConfirmButton: false
            });
            showLogin();
        } else {
            Swal.fire('Gagal', data.message || 'Terjadi kesalahan saat mendaftar', 'error');
        }
    } catch (err) {
        console.error("Register error:", err);
        Swal.fire('Error', 'Gagal terhubung ke server', 'error');
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
}

// --- VIEW SWITCHING LOGIC ---
// Local cache for receipts

function switchView(viewName) {
    console.log("Switching to view:", viewName);

    // 1. Hide all sections
    document.querySelectorAll('.dashboard-section').forEach(section => {
        section.classList.add('hidden');
    });

    // 2. Remove active state from all menu buttons
    const menus = ['dashboard', 'transactions', 'expenses', 'reports', 'members', 'settings'];
    menus.forEach(m => {
        const btn = document.getElementById(`menu-${m}`);
        if (btn) btn.classList.remove('bg-blue-700');
    });

    // 3. Show target section
    const targetSection = document.getElementById(`section-${viewName}`);
    if (targetSection) targetSection.classList.remove('hidden');

    // 4. Set active menu button
    const activeBtn = document.getElementById(`menu-${viewName}`);
    if (activeBtn) activeBtn.classList.add('bg-blue-700');

    // 5. Update Title
    const titleMap = {
        'dashboard': 'Ringkasan Keuangan',
        'transactions': 'Riwayat Transaksi Lengkap',
        'expenses': 'Daftar Pengeluaran Organisasi',
        'reports': 'Laporan & Analisis',
        'members': 'Manajemen Anggota'
    };
    document.getElementById('viewTitle').innerText = titleMap[viewName] || 'KASKU';

    // 6. Reload data for specific view
    if (viewName === 'members') fetchMembers();
    if (viewName === 'transactions') fetchTransactions();
    if (viewName === 'expenses') fetchOrgExpenses();
    if (viewName === 'dashboard') fetchStats();
    if (viewName === 'reports') fetchStats(); // Reports juga pake data stats
    if (viewName === 'settings') loadSettingsToUI();
}

async function editTrx(id) {
    const trx = lastFetchedTransactions.find(t => t.id == id);
    if (!trx) return;

    const { value: formValues } = await Swal.fire({
        title: 'Edit Transaksi',
        html:
            `<label class="block text-left text-xs mb-1">Tipe</label>
            <select id="swal-type" class="swal2-input mt-0! w-full!">
                <option value="INCOME" ${trx.type === 'INCOME' ? 'selected' : ''}>Pemasukan</option>
                <option value="EXPENSE" ${trx.type === 'EXPENSE' ? 'selected' : ''}>Pengeluaran</option>
            </select>` +
            `<label class="block text-left text-xs mt-3 mb-1">Jumlah</label>
            <input id="swal-amount" class="swal2-input mt-0! w-full!" type="number" value="${trx.amount}">` +
            `<label class="block text-left text-xs mt-3 mb-1">Kategori</label>
            <input id="swal-category" class="swal2-input mt-0! w-full!" value="${trx.category}">` +
            `<label class="block text-left text-xs mt-3 mb-1">Keterangan</label>
            <textarea id="swal-desc" class="swal2-textarea mt-0! w-full!">${trx.description}</textarea>`,
        focusConfirm: false,
        showCancelButton: true,
        preConfirm: () => {
            return {
                type: document.getElementById('swal-type').value,
                amount: document.getElementById('swal-amount').value,
                category: document.getElementById('swal-category').value,
                description: document.getElementById('swal-desc').value
            }
        }
    });

    if (formValues) {
        try {
            const res = await fetch(`${API_URL}/transactions/${id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(formValues)
            });
            if (res.ok) {
                Swal.fire('Berhasil', 'Transaksi diperbarui', 'success');
                fetchTransactions();
                fetchStats();
            }
        } catch (err) { console.error(err); }
    }
}

async function deleteTrx(id) {
    Swal.fire({
        title: 'Hapus Transaksi?',
        text: "Tindakan ini tidak dapat dibatalkan!",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
        if (result.isConfirmed) {
            try {
                const res = await fetch(`${API_URL}/transactions/${id}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (res.ok) {
                    Swal.fire('Terhapus!', 'Transaksi telah dihapus.', 'success');
                    fetchTransactions();
                    fetchStats();
                }
            } catch (err) { console.error(err); }
        }
    });
}

function loadSettingsToUI() {
    if (userRole === 'MEMBER') {
        document.getElementById('setOrgName').value = userName;
    } else {
        document.getElementById('setOrgName').value = orgSettings.org_name;
        document.getElementById('setBriAccount').value = orgSettings.bri_account;
        document.getElementById('setDanaNumber').value = orgSettings.dana_number;
        document.getElementById('setMonthlyFee').value = orgSettings.monthly_fee;
        document.getElementById('setLateFee').value = orgSettings.late_fee;
        document.getElementById('setDueDay').value = orgSettings.due_day;
    }
}

async function fetchSettings() {
    try {
        const res = await fetch(`${API_URL}/settings`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
            orgSettings = await res.json();
            // Update UI settings inputs if they exist
            if (document.getElementById('setOrgName')) document.getElementById('setOrgName').value = orgSettings.org_name;
            if (document.getElementById('setBriAccount')) document.getElementById('setBriAccount').value = orgSettings.bri_account;
            if (document.getElementById('setDanaNumber')) document.getElementById('setDanaNumber').value = orgSettings.dana_number;
            if (document.getElementById('setMonthlyFee')) document.getElementById('setMonthlyFee').value = orgSettings.monthly_fee;
            if (document.getElementById('setLateFee')) document.getElementById('setLateFee').value = orgSettings.late_fee;
            if (document.getElementById('setDueDay')) document.getElementById('setDueDay').value = orgSettings.due_day;

            const logoText = document.querySelector('.sidebar-logo span');
            if (logoText) logoText.innerText = orgSettings.org_name;
        }
    } catch (err) { console.error('Error fetchSettings:', err); }
}

async function saveSettings() {
    if (userRole === 'MEMBER') {
        return updatePersonalProfile();
    }

    const org_name = document.getElementById('setOrgName').value;
    const bri_account = document.getElementById('setBriAccount').value;
    const dana_number = document.getElementById('setDanaNumber').value;
    const monthly_fee = document.getElementById('setMonthlyFee').value;
    const late_fee = document.getElementById('setLateFee').value;
    const due_day = document.getElementById('setDueDay').value;

    try {
        Swal.fire({ title: 'Menyimpan...', didOpen: () => Swal.showLoading() });
        const res = await fetch(`${API_URL}/settings`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ org_name, bri_account, dana_number, monthly_fee, late_fee, due_day })
        });

        if (res.ok) {
            orgSettings = { org_name, bri_account, dana_number, monthly_fee, late_fee, due_day };
            Swal.fire('Berhasil', 'Pengaturan berhasil diperbarui', 'success');
            fetchSettings(); // Refresh sidebar logo etc
        } else {
            Swal.fire('Gagal', 'Gagal menyimpan pengaturan', 'error');
        }
    } catch (err) { console.error(err); }
}

async function updatePersonalProfile() {
    const full_name = document.getElementById('setOrgName').value; // Reuse org name field as Full Name for Member
    const password = prompt("Masukkan password baru jika ingin mengganti (kosongkan jika tidak):");

    try {
        Swal.fire({ title: 'Menyimpan Profil...', didOpen: () => Swal.showLoading() });
        // Need to extract user ID from token or have it stored
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(function (c) {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));
        const userId = JSON.parse(jsonPayload).id;

        const res = await fetch(`${API_URL}/auth/profile/${userId}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ full_name, password: password || undefined })
        });

        if (res.ok) {
            userName = full_name;
            localStorage.setItem('kasku_name', full_name);
            document.getElementById('userNameDisplay').innerText = full_name;
            Swal.fire('Berhasil', 'Profil berhasil diperbarui', 'success');
        } else {
            Swal.fire('Gagal', 'Gagal memperbarui profil', 'error');
        }
    } catch (err) { console.error(err); }
}

function viewReceipt(trxId) {
    const trx = lastFetchedTransactions.find(t => t.id == trxId);
    if (!trx) return;

    document.getElementById('rec-id').innerText = `#TRX-${trx.id.toString().padStart(4, '0')}`;
    document.getElementById('rec-date').innerText = new Date(trx.created_at).toLocaleString('id-ID', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    document.getElementById('rec-user').innerText = trx.user_name || 'Anggota Kasku';
    document.getElementById('rec-amount').innerText = formatRupiah(trx.amount);
    document.getElementById('rec-cat').innerText = trx.category;
    document.getElementById('rec-desc').innerText = trx.description;

    // Logic Simulasi di Struk
    const simArea = document.getElementById('simulationGatewayArea');
    const isPending = trx.status === 'PENDING';
    const hasSimTag = trx.description.includes('[BRI]') || trx.description.includes('[DANA]');

    if (isPending && hasSimTag) {
        simArea.classList.remove('hidden');
        const btn = document.getElementById('simPayBtn');
        // Remove old listeners to avoid multiple fires
        const newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);
        newBtn.onclick = () => simulatePayment(trxId);
    } else {
        simArea.classList.add('hidden');
    }

    document.getElementById('receiptModal').classList.remove('hidden');
}

async function fetchMembers() {
    const tbody = document.getElementById('memberListTable');
    tbody.innerHTML = '<tr><td colspan="4" class="text-center py-4">Memuat data anggota...</td></tr>';

    try {
        const res = await fetch(`${API_URL}/auth/users`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
            const data = await res.json();
            tbody.innerHTML = '';

            if (data.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" class="text-center py-4 text-gray-500 italic">Belum ada anggota yang terdaftar</td></tr>';
                return;
            }

            data.forEach(user => {
                const date = new Date(user.created_at).toLocaleDateString('id-ID');
                tbody.innerHTML += `
                    <tr class="hover:bg-gray-50 transition">
                        <td class="px-6 py-4 font-bold text-blue-600">${user.username}</td>
                        <td class="px-6 py-4">${user.full_name}</td>
                        <td class="px-6 py-4">
                            <span class="px-2 py-1 rounded text-xs font-semibold ${user.role === 'ADMIN' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}">
                                ${user.role}
                            </span>
                        </td>
                        <td class="px-6 py-4 text-center">
                            ${userRole === 'ADMIN' ? `<button onclick="deleteMember(${user.id}, '${user.username}')" class="text-red-500 hover:text-red-700 p-1" title="Hapus Anggota">🗑️ Hapus</button>` : '-'}
                        </td>
                    </tr>
                `;
            });
        } else {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center py-4 text-red-500">Gagal memuat data anggota</td></tr>';
        }
    } catch (err) {
        console.error(err);
        tbody.innerHTML = '<tr><td colspan="4" class="text-center py-4 text-red-500">Terjadi kesalahan koneksi</td></tr>';
    }
}

async function deleteMember(userId, username) {
    document.getElementById('delMemberId').value = userId;
    document.getElementById('delMemberName').innerText = username || 'ini';
    document.getElementById('delReason').value = ''; // Reset reason
    document.getElementById('delPermanent').checked = false; // Reset checkbox

    document.getElementById('deleteMemberModal').classList.remove('hidden');
}

async function confirmDeleteMember() {
    const userId = document.getElementById('delMemberId').value;
    const reason = document.getElementById('delReason').value;
    const permanent = document.getElementById('delPermanent').checked;

    if (!reason.trim()) {
        Swal.fire('Error', 'Mohon isi alasan penghapusan!', 'warning');
        return;
    }

    const btn = document.querySelector('button[onclick="confirmDeleteMember()"]');
    const originalText = btn.innerText;
    btn.innerText = "Memproses...";
    btn.disabled = true;

    try {
        const res = await fetch(`${API_URL}/auth/users/${userId}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ reason, permanent })
        });

        if (res.ok) {
            Swal.fire('Berhasil', 'Anggota telah dinonaktifkan.', 'success');
            closeModal('deleteMemberModal');
            fetchMembers();
        } else {
            const data = await res.json();
            Swal.fire('Gagal', data.message || 'Gagal menghapus anggota', 'error');
        }
    } catch (err) {
        console.error(err);
        Swal.fire('Error', 'Terjadi kesalahan koneksi', 'error');
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
}

function showDashboard() {
    loginView.classList.add('hidden');
    dashboardView.classList.remove('hidden');

    // Set Header Info
    document.getElementById('userNameDisplay').innerText = userName || 'User';
    document.getElementById('currentDate').innerText = new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    // Set Role Badge
    const badge = document.getElementById('userRoleBadge');
    badge.innerText = userRole;

    if (userRole === 'ADMIN') {
        badge.className = "font-bold px-2 py-1 rounded bg-red-100 text-red-700 text-xs";
        document.getElementById('menu-members').classList.remove('hidden');
        document.getElementById('menu-settings').innerHTML = '<span class="mr-3">⚙️</span> Pengaturan';
        document.getElementById('settingsTitle').innerText = "Pengaturan Organisasi";
        document.getElementById('labelSetOrgName').innerText = "Nama Organisasi / Grup";
        document.querySelectorAll('.admin-only').forEach(el => el.classList.remove('hidden'));

        // Show all cards
        document.getElementById('card-income').classList.remove('hidden');
        document.getElementById('card-expense').classList.remove('hidden');
        document.getElementById('card-today').classList.remove('hidden');

        // Hide org expenses section for admin
        const orgExpSection = document.getElementById('orgExpensesSection');
        if (orgExpSection) orgExpSection.classList.add('hidden');

        document.getElementById('addMemberBtnInline').classList.remove('hidden');
        document.getElementById('btnInputTrx').classList.remove('hidden');

        document.getElementById('trxType').innerHTML = `
            <option value="INCOME">Pemasukan (Uang Masuk)</option>
            <option value="EXPENSE">Pengeluaran (Uang Keluar)</option>
        `;
    } else {
        badge.className = "font-bold px-2 py-1 rounded bg-green-100 text-green-700 text-xs";
        document.getElementById('menu-members').classList.add('hidden');
        document.getElementById('menu-settings').innerHTML = '<span class="mr-3">👤</span> Profil Saya';
        document.getElementById('settingsTitle').innerText = "Profil Pribadi";
        document.getElementById('labelSetOrgName').innerText = "Nama Lengkap";
        document.querySelectorAll('.admin-only').forEach(el => el.classList.add('hidden'));

        // Hide cards for members, show only Saldo
        document.getElementById('card-income').classList.add('hidden');
        document.getElementById('card-expense').classList.add('hidden');
        document.getElementById('card-today').classList.add('hidden');

        // Show org expenses section for members
        const orgExpSection = document.getElementById('orgExpensesSection');
        if (orgExpSection) {
            orgExpSection.classList.remove('hidden');
            fetchOrgExpenses();
        }

        // Show fee history section for members
        const feeHistSection = document.getElementById('feeHistorySection');
        if (feeHistSection) {
            feeHistSection.classList.remove('hidden');
            fetchMyFeeHistory();
        }

        document.getElementById('addMemberBtnInline').classList.add('hidden');
        document.getElementById('btnInputTrx').classList.remove('hidden');

        document.getElementById('trxType').innerHTML = `
            <option value="INCOME">Pemasukan (Uang Masuk)</option>
        `;
    }

    switchView('dashboard'); // Default view
}

async function fetchStats() {
    const filterMonth = document.getElementById('filterMonthReport')?.value || '';
    try {
        let url = `${API_URL}/stats`;
        if (filterMonth) url += `?month=${filterMonth}`;

        const res = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
            const data = await res.json();

            // 1. Update Cards
            document.getElementById('balanceDisplay').innerText = formatRupiah(data.balance);
            document.getElementById('incomeDisplay').innerText = formatRupiah(data.totals.total_income);
            document.getElementById('expenseDisplay').innerText = formatRupiah(data.totals.total_expense);

            // Today Card
            document.getElementById('todayCount').innerText = data.today.count;
            document.getElementById('todayIncome').innerText = formatRupiah(data.today.income);
            document.getElementById('todayExpense').innerText = formatRupiah(data.today.expense);

            // 2. Render Tables (Full Report)
            renderReportTables(data.monthly, data.categories);
        }
    } catch (err) { console.error(err); }
}

async function fetchOrgExpenses() {
    const tbody = document.getElementById('orgExpensesList');
    if (!tbody) return;

    const filterMonth = document.getElementById('filterMonthExpense')?.value || '';
    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4">Memuat...</td></tr>';

    try {
        let url = `${API_URL}/expenses`;
        if (filterMonth) url += `?month=${filterMonth}`;

        const res = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
            const data = await res.json();
            tbody.innerHTML = '';

            if (data.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-gray-400">Belum ada pengeluaran</td></tr>';
                return;
            }

            data.forEach(trx => {
                const date = new Date(trx.created_at).toLocaleDateString('id-ID');
                tbody.innerHTML += `
                    <tr class="hover:bg-gray-50 transition">
                        <td class="px-6 py-4">${date}</td>
                        <td class="px-6 py-4">
                            ${trx.description}
                            ${trx.fee_period ? `<br><span class="text-[10px] font-bold text-blue-500 uppercase">Periode: ${new Date(trx.fee_period + '-01').toLocaleString('id-ID', { month: 'long', year: 'numeric' })}</span>` : ''}
                        </td>
                        <td class="px-6 py-4 text-xs text-gray-500">${trx.category}</td>
                        <td class="px-6 py-4 font-mono text-red-600 font-bold">${formatRupiah(trx.amount)}</td>
                        <td class="px-6 py-4 text-center">
                            <button onclick="viewReceipt(${trx.id})" class="bg-blue-100 text-blue-700 px-3 py-1 rounded text-xs font-bold hover:bg-blue-200 transition">Lihat Nota</button>
                        </td>
                    </tr>
                `;
            });

            // Update lastFetchedTransactions to include these for receipt viewing
            lastFetchedTransactions = [...lastFetchedTransactions, ...data];
        }
    } catch (err) { console.error(err); }
}


function renderReportTables(monthlyData, categoryData) {
    const monthlyTable = document.getElementById('reportMonthlyTable');
    const categoryTable = document.getElementById('reportCategoryTable');

    if (monthlyTable) {
        monthlyTable.innerHTML = '';
        monthlyData.forEach(d => {
            const diff = d.income - d.expense;
            monthlyTable.innerHTML += `
                <tr class="hover:bg-gray-50 transition">
                    <td class="px-6 py-4 font-bold text-blue-600">${d.month}</td>
                    <td class="px-6 py-4 text-right text-green-600 font-medium">${formatRupiah(d.income)}</td>
                    <td class="px-6 py-4 text-right text-red-600 font-medium">${formatRupiah(d.expense)}</td>
                    <td class="px-6 py-4 text-right font-bold ${diff >= 0 ? 'text-blue-600' : 'text-orange-600'}">${formatRupiah(diff)}</td>
                </tr>
            `;
        });
    }

    if (categoryTable) {
        categoryTable.innerHTML = '';
        categoryData.forEach(c => {
            categoryTable.innerHTML += `
                <tr class="hover:bg-gray-50 transition">
                    <td class="px-6 py-4 font-medium text-gray-800">${c.category}</td>
                    <td class="px-6 py-4 text-right font-mono font-bold text-red-600">${formatRupiah(c.total)}</td>
                </tr>
            `;
        });
    }
}

async function fetchTransactions() {
    const tableRecent = document.getElementById('recentTransactionList');
    const tableFull = document.getElementById('fullTransactionList');
    const filterMonth = document.getElementById('filterMonthTrx')?.value || '';

    tableRecent.innerHTML = '<tr><td class="text-center py-4">Memuat...</td></tr>';
    tableFull.innerHTML = '<tr><td colspan="7" class="text-center py-4">Memuat...</td></tr>';

    try {
        let url = `${API_URL}/transactions`;
        if (filterMonth) url += `?month=${filterMonth}`;

        const res = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
            const data = await res.json();
            lastFetchedTransactions = data; // Cache for receipt
            renderTables(data);
        }
    } catch (err) { console.error(err); }
}

// Transaction Actions
function updatePaymentInstructions() {
    const method = document.getElementById('trxMethod').value;
    const infoDiv = document.getElementById('paymentInstructions');
    const textEl = document.getElementById('instructionText');

    if (method === 'CASH') {
        infoDiv.classList.add('hidden');
    } else {
        infoDiv.classList.remove('hidden');
        if (method === 'BRI') {
            textEl.innerHTML = `Silakan transfer ke <b>BRI: ${orgSettings.bri_account} (A.N. ${orgSettings.org_name})</b>`;
        } else if (method === 'DANA') {
            textEl.innerHTML = `Silakan top-up ke <b>DANA: ${orgSettings.dana_number} (A.N. ${orgSettings.org_name})</b>`;
        }
    }
}

function checkCategory() {
    const cat = document.getElementById('trxCategory').value;
    const amountInput = document.getElementById('trxAmount');
    const periodArea = document.getElementById('feePeriodArea');
    const descInput = document.getElementById('trxDesc');

    if (cat === 'Iuran Wajib') {
        amountInput.value = orgSettings.monthly_fee || 10000;
        periodArea.classList.remove('hidden');
        // Set default month to current
        const now = new Date();
        const month = (now.getMonth() + 1).toString().padStart(2, '0');
        document.getElementById('trxFeePeriod').value = `${now.getFullYear()}-${month}`;
        descInput.placeholder = "Bulan " + now.toLocaleString('id-ID', { month: 'long', year: 'numeric' });
    } else {
        periodArea.classList.add('hidden');
    }
}

async function submitTransaction() {
    const type = document.getElementById('trxType').value;
    const amount = document.getElementById('trxAmount').value;
    const category = document.getElementById('trxCategory').value;
    const description = document.getElementById('trxDesc').value;
    const method = document.getElementById('trxMethod').value;
    const fee_period = document.getElementById('trxFeePeriod').value;
    const created_at = document.getElementById('trxCreatedAt').value;

    if (!amount || !description) return Swal.fire('Gagal', 'Semua form harus diisi', 'warning');

    try {
        const res = await fetch(`${API_URL}/transactions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ type, amount, category, description, method, fee_period, created_at })
        });

        if (res.ok) {
            Swal.fire('Berhasil', 'Transaksi berhasil disimpan', 'success');
            closeModal('transactionModal');
            document.getElementById('paymentInstructions').classList.add('hidden'); // Reset
            document.getElementById('feePeriodArea').classList.add('hidden'); // Reset
            fetchStats();
            fetchTransactions();

            // Clear form
            document.getElementById('trxAmount').value = '';
            document.getElementById('trxDesc').value = '';
            document.getElementById('trxMethod').value = 'CASH';
            document.getElementById('trxFeePeriod').value = '';
            document.getElementById('trxCreatedAt').value = '';
        } else {
            const d = await res.json();
            Swal.fire('Gagal', d.message, 'error');
        }
    } catch (err) { console.error(err); }
}

async function simulatePayment(trxId) {
    const trx = lastFetchedTransactions.find(t => t.id == trxId);
    if (!trx) return;

    Swal.fire({
        title: 'Simulasi Pembayaran',
        text: `Konfirmasi pembayaran otomatis via ${trx.description.split(']')[0].replace('[', '')}?`,
        icon: 'info',
        showCancelButton: true,
        confirmButtonText: 'Bayar Sekarang',
        cancelButtonText: 'Nanti'
    }).then(async (result) => {
        if (result.isConfirmed) {
            Swal.fire({ title: 'Memproses...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

            try {
                const res = await fetch(`${API_URL}/transactions/${trxId}/confirm`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ action: 'CONFIRM' })
                });

                if (res.ok) {
                    Swal.fire('Berhasil!', 'Pembayaran telah dikonfirmasi otomatis melalui Simulation Callback.', 'success');
                    closeModal('receiptModal');
                    fetchStats();
                    fetchTransactions();
                } else {
                    const d = await res.json();
                    Swal.fire('Gagal', 'Gagal memproses simulasi.', 'error');
                }
            } catch (err) { console.error(err); }
        }
    });
}

async function confirmTrx(id, action) {
    try {
        const res = await fetch(`${API_URL}/transactions/${id}/confirm`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ action })
        });

        if (res.ok) {
            Swal.fire('Sukses', `Transaksi berhasil di-${action.toLowerCase()}`, 'success');
            fetchStats();
            fetchTransactions();
        } else {
            Swal.fire('Gagal', 'Terjadi kesalahan', 'error');
        }
    } catch (err) { console.error(err); }
}

async function uploadProof(trxId) {
    const { value: file } = await Swal.fire({
        title: 'Upload Bukti Bayar',
        input: 'file',
        inputAttributes: {
            'accept': 'image/*',
            'aria-label': 'Upload foto bukti transfer'
        },
        showCancelButton: true,
        confirmButtonText: 'Upload',
        cancelButtonText: 'Batal'
    });

    if (file) {
        const formData = new FormData();
        formData.append('proof', file);

        Swal.fire({ title: 'Mengunggah...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

        try {
            const res = await fetch(`${API_URL}/wallet/transactions/${trxId}/upload-proof`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData
            });

            if (res.ok) {
                Swal.fire('Berhasil', 'Bukti pembayaran berhasil diunggah', 'success');
                fetchTransactions();
            } else {
                const data = await res.json();
                Swal.fire('Gagal', data.message || 'Gagal mengunggah bukti', 'error');
            }
        } catch (err) {
            console.error(err);
            Swal.fire('Error', 'Terjadi kesalahan saat mengunggah', 'error');
        }
    }
}

function viewProof(path) {
    if (!path) return Swal.fire('Info', 'Belum ada bukti yang diunggah', 'info');

    // Path usually starts with /uploads/
    const fullPath = `${API_URL}${path}`;

    Swal.fire({
        title: 'Bukti Pembayaran',
        imageUrl: fullPath,
        imageAlt: 'Bukti Pembayaran',
        width: 'auto',
        showCloseButton: true,
        confirmButtonText: 'Tutup'
    });
}


function renderTables(data) {
    const tableRecent = document.getElementById('recentTransactionList');
    const tableFull = document.getElementById('fullTransactionList');

    tableRecent.innerHTML = '';
    tableFull.innerHTML = '';

    if (data.length === 0) {
        const noData = '<tr><td colspan="7" class="text-center py-4 text-gray-400">Belum ada transaksi</td></tr>';
        tableRecent.innerHTML = noData;
        tableFull.innerHTML = noData;
        return;
    }

    // 1. Render Full Table
    data.forEach(trx => {
        const date = new Date(trx.created_at).toLocaleDateString('id-ID');
        const isPending = trx.status === 'PENDING';
        const isConfirmed = trx.status === 'CONFIRMED';
        const isSimulation = trx.description.includes('[BRI]') || trx.description.includes('[DANA]');
        const statusColor = isPending ? 'text-yellow-600 bg-yellow-100' : (trx.status === 'CONFIRMED' ? 'text-green-600 bg-green-100' : 'text-red-600 bg-red-100');

        let actionButtons = '-';
        if (isPending && userRole === 'ADMIN') {
            actionButtons = `
                <div class="flex flex-col gap-1 items-center">
                    <div class="flex justify-center gap-2">
                        <button onclick="confirmTrx(${trx.id}, 'CONFIRM')" class="bg-green-500 text-white px-2 py-1 rounded text-xs hover:bg-green-600 shadow-sm" title="Terima">✔ Lunas</button>
                        ${isSimulation ? `<button onclick="simulatePayment(${trx.id})" class="bg-blue-500 text-white px-2 py-1 rounded text-xs hover:bg-blue-600 shadow-sm" title="Simulasi Bayar">⚡</button>` : ''}
                        <button onclick="confirmTrx(${trx.id}, 'REJECT')" class="bg-red-500 text-white px-2 py-1 rounded text-xs hover:bg-red-600 shadow-sm" title="Tolak">✖</button>
                    </div>
                    ${trx.proof_path ? `<button onclick="viewProof('${trx.proof_path}')" class="bg-blue-100 text-blue-700 px-2 py-1 rounded text-[10px] font-bold hover:bg-blue-200 transition">Lihat Bukti TF</button>` : ''}
                </div>
            `;
        } else if (isPending && isSimulation) {
            actionButtons = `
                <button onclick="simulatePayment(${trx.id})" class="bg-blue-600 text-white px-3 py-1 rounded-lg text-xs font-bold hover:bg-blue-700 transition flex items-center gap-1 mx-auto">
                    Simulasi Bayar
                </button>
            `;
        } else if (isConfirmed) {
            if (userRole === 'ADMIN') {
                actionButtons = `
                    <div class="flex flex-col gap-1 items-center">
                        <div class="flex gap-1">
                            <button onclick="viewReceipt(${trx.id})" class="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-bold hover:bg-blue-200 transition">Struk</button>
                            ${trx.proof_path ? `<button onclick="viewProof('${trx.proof_path}')" class="bg-green-100 text-green-700 px-2 py-1 rounded text-xs font-bold hover:bg-green-200 transition">Bukti</button>` : ''}
                        </div>
                        <button onclick="deleteTrx(${trx.id})" class="bg-red-500 text-white px-2 py-1 rounded text-[10px] hover:bg-red-600 transition" title="Hapus Riwayat">🗑️ Hapus</button>
                    </div>
                `;
            } else {
                actionButtons = `
                    <div class="flex flex-col gap-1 items-center">
                        <button onclick="viewReceipt(${trx.id})" class="bg-blue-100 text-blue-700 px-3 py-1 rounded-lg text-xs font-bold hover:bg-blue-200 transition flex items-center gap-1 mx-auto w-full justify-center">
                            Struk
                        </button>
                        ${trx.proof_path ? `<button onclick="viewProof('${trx.proof_path}')" class="bg-green-100 text-green-700 px-3 py-1 rounded-lg text-xs font-bold hover:bg-green-200 transition flex items-center gap-1 mx-auto w-full justify-center">Lihat Bukti</button>` : ''}
                    </div>
                `;
            }
        } else if (isPending) {
            if (userRole === 'MEMBER') {
                actionButtons = `
                    <div class="flex flex-col gap-1">
                        <button onclick="uploadProof(${trx.id})" class="bg-blue-600 text-white px-2 py-1 rounded text-[10px] font-bold hover:bg-blue-700 transition">
                            ${trx.proof_path ? 'Ganti Bukti' : 'Upload Bukti'}
                        </button>
                        ${trx.proof_path ? `<button onclick="viewProof('${trx.proof_path}')" class="bg-gray-200 text-gray-700 px-2 py-1 rounded text-[10px] font-bold hover:bg-gray-300 transition">Cek Bukti</button>` : ''}
                    </div>
                `;
            } else if (userRole === 'ADMIN') {
                actionButtons = `
                    <div class="flex flex-col gap-1 items-center">
                        <div class="flex justify-center gap-1">
                            <button onclick="editTrx(${trx.id})" class="bg-yellow-500 text-white p-1 rounded hover:bg-yellow-600 shadow-sm" title="Edit">✏️</button>
                            <button onclick="deleteTrx(${trx.id})" class="bg-gray-500 text-white p-1 rounded hover:bg-gray-600 shadow-sm" title="Hapus">🗑️</button>
                        </div>
                        <span class="text-[10px] text-gray-400 italic">Pending Transfer</span>
                    </div>
                `;
            } else {
                actionButtons = '<span class="text-xs text-gray-400 italic">Pending</span>';
            }
        }

        const row = `
            <tr class="hover:bg-gray-50 transition">
                <td class="px-6 py-4">${date}</td>
                <td class="px-6 py-4 font-medium">${trx.user_name || 'User'}</td>
                <td class="px-6 py-4">
                    ${trx.description}
                    ${trx.fee_period ? `<br><span class="text-[10px] font-bold text-blue-500 uppercase">Periode: ${new Date(trx.fee_period + '-01').toLocaleString('id-ID', { month: 'long', year: 'numeric' })}</span>` : ''}
                    <br><span class="text-xs text-gray-400">${trx.category}</span>
                </td>
                <td class="px-6 py-4">
                    <span class="${trx.type === 'INCOME' ? 'text-green-600' : 'text-red-600'} font-bold">
                        ${trx.type === 'INCOME' ? 'masuk' : 'keluar'}
                    </span>
                </td>
                <td class="px-6 py-4 font-mono">${formatRupiah(trx.amount)}</td>
                <td class="px-6 py-4">
                    <span class="px-2 py-1 rounded text-xs font-semibold ${statusColor}">${trx.status}</span>
                </td>
                <td class="px-6 py-4 text-center">${actionButtons}</td>
            </tr>
        `;
        tableFull.innerHTML += row;
    });

    // 2. Render Recent Table (Limit to 5)
    data.slice(0, 5).forEach(trx => {
        const date = new Date(trx.created_at).toLocaleDateString('id-ID');
        tableRecent.innerHTML += `
            <tr class="hover:bg-gray-50 transition cursor-pointer" onclick="viewReceipt(${trx.id})">
                <td class="px-6 py-3">
                    <div class="font-medium text-gray-800">${trx.description}</div>
                    <div class="text-xs text-gray-400">${date} • ${trx.category}</div>
                </td>
                <td class="px-6 py-3 text-right">
                    <div class="font-bold ${trx.type === 'INCOME' ? 'text-green-600' : 'text-red-600'}">
                        ${trx.type === 'INCOME' ? '+' : '-'}${formatRupiah(trx.amount)}
                    </div>
                </td>
            </tr>
        `;
    });
}

// --- MISSING FUNCTIONS ---

function formatRupiah(number) {
    if (number === undefined || number === null) return 'Rp 0';
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
    }).format(number);
}

function openTransactionModal() {
    document.getElementById('transactionModal').classList.remove('hidden');
    // Set default date to today
    const now = new Date();
    const date = now.toISOString().split('T')[0];
    document.getElementById('trxCreatedAt').value = date;

    // Default values
    document.getElementById('trxMethod').value = 'CASH';
    document.getElementById('trxCategory').value = 'Operasional';
    document.getElementById('paymentInstructions').classList.add('hidden');
    document.getElementById('feePeriodArea').classList.add('hidden');
}

function openAddMemberModal() {
    document.getElementById('addMemberModal').classList.remove('hidden');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.add('hidden');
}

async function saveNewMember() {
    const username = document.getElementById('newUsername').value;
    const full_name = document.getElementById('newFullName').value;
    const password = document.getElementById('newPassword').value;

    if (!username || !full_name || !password) {
        Swal.fire('Error', 'Semua kolom wajib diisi!', 'error');
        return;
    }

    try {
        Swal.fire({ title: 'Menyimpan...', didOpen: () => Swal.showLoading() });
        const res = await fetch(`${API_URL}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, full_name, password, role: 'MEMBER' })
        });

        if (res.ok) {
            Swal.fire('Berhasil', 'Anggota baru berhasil ditambahkan', 'success');
            closeModal('addMemberModal');
            fetchMembers();
            // Clear form
            document.getElementById('newUsername').value = '';
            document.getElementById('newFullName').value = '';
            document.getElementById('newPassword').value = '';
        } else {
            const data = await res.json();
            Swal.fire('Gagal', data.message || 'Gagal menambah anggota', 'error');
        }
    } catch (err) {
        console.error(err);
        Swal.fire('Error', 'Gagal terhubung ke server', 'error');
    }
}

async function fetchMyFeeHistory() {
    console.log("Fetching fee history...");
}

async function payMonthlyFee(month) {
    console.log("Paying fee for month:", month);
}

