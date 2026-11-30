# Panduan Menghubungkan LemburKu ke Google Sheet Overtime Anda (3 Menit)

Skrip [Code.gs](./Code.gs) ini menulis langsung ke **tabel Workday (`baris 7–21`)** dan **tabel Off Day (`baris 27–33`)** pada **`Sheet1`** Google Sheet Overtime Anda **tanpa menyentuh logo, nama, NIK, jabatan, maupun blok tanda tangan**.

---

## Langkah 1: Pasang `Code.gs` di Google Sheet Overtime Anda
1. Buka Google Sheet Overtime Anda > klik **Extensions (Ekstensi) > Apps Script**.
2. Hapus kode kosong yang ada, lalu salin seluruh isi [Code.gs](./Code.gs) dan tempel ke editor.
3. Ganti baris `const DEFAULT_SECRET_PIN = "123456";` menjadi **PIN Rahasia pribadi Anda**.
4. Simpan (**Ctrl+S**).

## Langkah 2: Jalankan `setupDatabase` (1 Kali Saja)
1. Pilih fungsi **`setupDatabase`** di toolbar atas > klik **Run (Jalankan)**.
2. Berikan izin akses Google (*Review permissions > Akun Anda > Advanced > Go to ... (unsafe) > Allow*).
3. Tab kecil **`Pengaturan_App`** akan dibuat otomatis untuk menyimpan PIN & batas kuota 40 jam Anda. **`Sheet1` tetap utuh 100%.**

## Langkah 3: Deploy sebagai Web App
1. Klik **Deploy > New deployment**.
2. Pilih tipe **Web app**:
   - **Execute as:** `Me`
   - **Who has access:** **`Anyone`** *(tetap dikunci oleh PIN Rahasia Anda)*.
3. Klik **Deploy**, salin **Web App URL** (`/exec`).

## Langkah 4: Login di Aplikasi HP LemburKu
1. Buka link aplikasi **LemburKu**, masukkan **Web App URL** dan **PIN Rahasia** Anda.
2. Kembalikan akses berbagi Google Sheet Anda ke **Terbatas (Restricted)** agar file tetap privat!
