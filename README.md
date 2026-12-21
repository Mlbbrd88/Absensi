# Absensi Wajah (gratis)

Sistem absensi karyawan dengan **pengenalan wajah**: jam masuk, istirahat, pulang, cuti, laporan bulanan, login/logout **dengan verifikasi 2 langkah (Google Authenticator)**, dan admin untuk membuat user. Data di Google Sheets, foto di Google Drive (Cloudflare R2 hanya opsional). **Tanpa biaya, tanpa kartu kredit** untuk versi dasar.

## Bayangkan seperti kantor

| Bagian sistem | Seperti apa di kantor |
|---|---|
| Website (GitHub Pages) | Loket tempat karyawan datang |
| Google Apps Script | Petugas yang memeriksa wajah dan mencatat |
| Google Sheets | Buku catatan absensi |
| Google Drive | Lemari penyimpan foto |

## Mulai dari sini (4 langkah)

1. **Taruh file ini di GitHub**: buka [`panduan/PANDUAN-LENGKAP.md`](panduan/PANDUAN-LENGKAP.md), Bagian 1.
2. **Pasang "petugas"** (Google Sheets + Apps Script): Bagian 2. Pengguna Google Workspace Enterprise: baca juga catatan Enterprise sebelum 2e (folder Shared Drive).
3. **Hubungkan website dan aktifkan**: Bagian 3 dan 4.
4. **Coba pakai**: Bagian 5.

Total waktu sekitar 30 menit. Semua lewat browser, tidak perlu menginstal apa pun.

## Isi folder

```
absensi-wajah/
├── docs/                  <- WEBSITE (ini yang dibuka karyawan)
│   ├── index.html
│   └── config.js          <- satu-satunya file yang Anda edit (isi URL dari Apps Script)
├── apps-script/           <- "PETUGAS" (backend), disalin ke Google Apps Script
│   ├── Code.gs
│   └── appsscript.json
├── cloudflare-worker/     <- OPSIONAL: jika ingin foto di Cloudflare R2 (10 GB gratis)
│   ├── worker.js
│   └── wrangler.toml
└── panduan/
    ├── PANDUAN-LENGKAP.md <- BACA INI
    ├── OPSIONAL-R2.md     <- pindah penyimpanan foto ke R2
    └── MASALAH-UMUM.md    <- jika ada error
```

## Keamanan singkat
- Tidak ada password/kunci rahasia di kode, jadi aman di GitHub. Password admin diisi lewat **Script Properties** di Google dan dihapus otomatis setelah dipakai.
- Login dilindungi **Google Authenticator** (kode 6 angka); percobaan salah dibatasi 5 kali, dan kode yang sama tidak bisa dipakai ulang.
- **Jangan** unggah foto absen atau data wajah ke GitHub (data biometrik). Foto hanya di Drive/R2.
- Pencocokan wajah ini belum anti-spoofing (foto layar HP bisa mengelabuinya). Cocok untuk kantor kecil dengan pengawasan.
