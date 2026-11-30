# LemburKu - Aplikasi PWA Pencatat Overtime Sheet

Aplikasi PWA mobile-first untuk mencatat lembur harian & hari libur langsung ke Google Sheet Overtime kantor (`Sheet1`, form `02-007.03`) **tanpa mengubah logo, nama karyawan, NIK, maupun blok tanda tangan**.

## Fitur Utama
1. **Input Cepat di Lapangan:** Masukkan tanggal, deskripsi pekerjaan/site, dan jam selesai (*Ending Time*). Hari (`Senin`–`Minggu`) dan *Starting Time* (`17:30` untuk Workday / `08:30` untuk Off Day) terisi otomatis.
2. **Pemisahan Tabel Otomatis:** Lembur di hari **Sabtu, Minggu, atau Tanggal Merah** otomatis masuk ke **Tabel Bawah (`Off Day`, baris 27–33)**; hari Senin–Jumat biasa masuk ke **Tabel Atas (`Workday`, baris 7–21)**.
3. **Pantauan Jatah Maksimal 40 Jam:** *Progress bar* & pratinjau *real-time* sisa/kelebihan kuota 40 jam (mendukung patokan *Hari Kerja* maupun *Gabungan*).
4. **Rumus Jam Akurat:** Menghitung durasi berdasarkan basis 60 menit (memperbaiki rumus pengurangan desimal lama) sambil tetap mempertahankan format tampilan `0.00` di Google Sheet.
5. **Gerbang Login Wajib & Auto-Update PWA:** Terkunci di halaman Login (Web App URL + PIN Rahasia) dan mendukung arsip bulanan otomatis ke tab baru + cetak PDF.

## Panduan Pemasangan Google Sheet
Ikuti langkah 3 menit pada [google-apps-script/PANDUAN-SETUP-GOOGLE-SHEET.md](./google-apps-script/PANDUAN-SETUP-GOOGLE-SHEET.md).
