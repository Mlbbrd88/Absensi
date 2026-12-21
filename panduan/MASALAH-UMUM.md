# Masalah Umum dan Solusinya

| Yang Anda lihat | Penyebab | Solusi |
|---|---|---|
| "API_URL belum diisi di index.html" | `config.js` belum diedit | Edit `docs/config.js`, isi URL `/exec` dari Apps Script (Panduan Bagian 3). Tunggu 1-3 menit lalu muat ulang (Ctrl+F5). |
| "Failed to fetch" saat login | Deploy belum benar | Di Apps Script: **Deploy > Manage deployments**, pastikan **Who has access = Anyone** dan URL berakhiran `/exec` (bukan `/dev`). |
| Kamera tidak muncul / "izin kamera ditolak" | Izin kamera ditolak, atau dibuka dari browser dalam aplikasi | Klik ikon gembok di address bar > izinkan Kamera. Buka lewat Chrome/Safari langsung. Alamat harus `https://`. |
| "Wajah tidak terdeteksi" | Terlalu gelap, terlalu jauh, atau terhalang masker/topi | Cari tempat terang, wajah tepat di tengah, jarak sekitar satu lengan. |
| "Terdeteksi lebih dari satu wajah" | Ada orang lain di belakang | Pastikan hanya satu wajah di kamera. |
| "Wajah tidak cocok (skor 0.xx)" | Pencahayaan berbeda dari saat pendaftaran | Minta admin klik **Reset wajah**, lalu daftar ulang di tempat yang sama dengan lokasi absen. Jika sering gagal, di sheet **Config** naikkan `ambangWajah` dari `0.5` ke `0.55`. Makin besar, makin longgar, dan makin mudah dikelabui. |
| "Sheet Users belum ada. Jalankan setup() dulu." | `setup` belum dijalankan | Apps Script > pilih fungsi `setup` > **Run**. |
| "Isi dulu Script Property ADMIN_PASSWORD" | Langkah 2d terlewat | Project Settings > Script Properties > tambah `ADMIN_PASSWORD`, lalu jalankan `setup` lagi. |
| Perubahan `Code.gs` tidak berlaku | Belum di-deploy versi baru | **Deploy > Manage deployments > pensil > Version: New version > Deploy**. |
| Jam masuk selisih beberapa jam | Zona waktu salah | Ubah `timeZone` di `appsscript.json` (mis. `Asia/Makassar`), Save, deploy versi baru. |
| Tombol absen abu-abu semua | Urutan belum sesuai, atau sedang cuti | Urutan: Masuk, Mulai Istirahat, Selesai Istirahat, Pulang. Cuti yang disetujui memblokir absen pada tanggal itu. |
| "Sesi habis" | Login berlaku maksimal 6 jam | Login lagi. |
| "Terlalu banyak percobaan" | 5 kali salah password atau salah kode 2FA | Tunggu 10 menit. |
| "Kode salah atau kedaluwarsa" | Jam HP tidak tepat, atau kode sudah berganti | Di HP aktifkan tanggal dan jam **otomatis**. Ketik kode yang sedang tampil (berganti tiap 30 detik). Kode yang sama tidak bisa dipakai dua kali. |
| "Waktu verifikasi habis" | Layar kode dibiarkan lebih dari 5 menit | Klik **Kembali** lalu login ulang. |
| Gambar QR tidak muncul | Koneksi ke penyedia pustaka QR terblokir | Pakai kunci teks di bawah QR: di Authenticator pilih "Masukkan kunci setup". |
| HP hilang / ganti HP | Kode 2FA terikat ke HP lama | Admin klik **Reset 2FA** di tab Pengguna. Untuk admin: lihat Panduan, bagian Google Authenticator. |
| Pertama kali buka, kamera lama aktif | Model wajah (±6 MB) sedang diunduh | Tunggu sebentar; berikutnya lebih cepat. Butuh internet. |
| Tautan foto tidak bisa dibuka | Foto Drive hanya untuk akun yang punya akses | Buka dengan akun Google yang punya akses ke folder **Foto Absensi** (akun admin/pemilik). |

## Lupa password admin
1. Apps Script > Project Settings > Script Properties > tambah `ADMIN_PASSWORD` dengan password baru (minimal 8 karakter).
2. Di Google Sheets, tab **Users**, hapus baris yang `role`-nya `admin`.
3. Jalankan fungsi `setup` lagi. Admin baru dibuat dengan password itu (username `admin`). Data absensi tidak hilang.

## Karyawan resign
Di tab **Pengguna**, klik **Nonaktifkan**. Riwayat absensinya tetap ada, tetapi akunnya tidak bisa login lagi.

## Masih bingung?
Catat pesan error yang muncul (atau foto layarnya), lalu tanyakan kembali beserta langkah yang sudah dicoba.
