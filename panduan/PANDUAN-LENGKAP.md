# Panduan Lengkap (langkah demi langkah)

Ikuti berurutan. Setiap langkah ada tulisan **Hasilnya** supaya Anda tahu sudah benar. Tampilan Google/GitHub bisa sedikit berbeda dari tulisan di sini, tetapi nama menunya sama.

---

## Bagian 1. Taruh file di GitHub (±5 menit)

**Kenapa?** GitHub menyimpan kode Anda dan sekaligus menjadi "alamat website" gratis.

1. Buka https://github.com dan masuk (atau **Sign up** jika belum punya akun).
2. Klik tanda **+** di kanan atas, lalu **New repository**.
3. Isi:
   - **Repository name**: `absensi-wajah`
   - Pilih **Public** (wajib agar website gratis bisa aktif)
   - Centang **Add a README file**
   - Klik **Create repository**
4. Di halaman repo, klik **Add file**, lalu **Upload files**.
5. Buka folder `absensi-wajah` di komputer Anda (hasil ekstrak zip). **Seret semua isinya** (folder `docs`, `apps-script`, `cloudflare-worker`, `panduan`, dan file `README.md`) ke kotak di halaman GitHub.
6. Tunggu semua terunggah, lalu klik **Commit changes** (tombol hijau di bawah).

**Hasilnya:** di halaman repo terlihat folder `docs`, `apps-script`, dan lainnya.

> Aman? Ya. Di dalam file ini **tidak ada password**. Jangan pernah mengunggah foto karyawan ke GitHub.

---

## Bagian 2. Pasang "petugas" di Google (±10 menit)

**Kenapa?** Bagian inilah yang mencatat absen ke Google Sheets dan menyimpan foto ke Google Drive.

### 2a. Buat buku catatan (Google Sheets)
1. Buka https://sheets.google.com, klik **Blank spreadsheet** (kosong).
2. Beri nama di kiri atas: `Database Absensi`.

### 2b. Buka Apps Script
1. Di Google Sheets, klik menu **Extensions** lalu **Apps Script**. Tab baru terbuka.
2. Hapus semua tulisan di file `Code.gs`.
3. Di GitHub, buka `apps-script/Code.gs`, klik tombol **Copy raw file** (ikon dua kotak, kanan atas isi file). Kembali ke Apps Script, **tempel (paste)**, lalu klik ikon disket **Save**.

### 2c. Atur zona waktu
1. Klik ikon **roda gigi** (Project Settings) di kiri.
2. Centang **Show "appsscript.json" manifest file in editor**.
3. Kembali ke ikon `< >` (Editor), klik file `appsscript.json`.
4. Hapus isinya, lalu tempel isi file `apps-script/appsscript.json` dari GitHub. Ubah `"Asia/Jakarta"` jika Anda di WITA (`Asia/Makassar`) atau WIT (`Asia/Jayapura`). Klik **Save**.

### 2d. Isi password admin (aman, tidak ditulis di kode)
1. Klik ikon **roda gigi** lagi, gulir ke **Script Properties**, klik **Add script property**.
2. **Property**: `ADMIN_PASSWORD`  **Value**: password pilihan Anda (minimal 8 karakter).
3. Klik **Save script properties**.

### 2e. Jalankan setup (sekali saja)
1. Kembali ke Editor (`< >`). Di bagian atas pilih fungsi **setup** dari daftar, lalu klik **Run**.
2. Google meminta izin: klik **Review permissions**, pilih akun Anda, **Advanced**, **Go to (nama proyek) (unsafe)**, lalu **Allow**. (Tulisan "unsafe" muncul karena aplikasi ini buatan Anda sendiri.)
3. Tunggu sampai di bawah tertulis **Execution completed**.

**Hasilnya:** di Google Sheets muncul tab **Users, Absensi, Cuti, Config**, dan di Google Drive muncul folder **Foto Absensi**.

### 2f. Jadikan "layanan web"
1. Klik **Deploy** (kanan atas), lalu **New deployment**.
2. Klik ikon roda gigi di samping "Select type", pilih **Web app**.
3. Isi:
   - **Execute as**: **Me**
   - **Who has access**: **Anyone**
4. Klik **Deploy**. **Salin "Web app URL"** (diawali `https://script.google.com/macros/s/...` dan berakhiran `/exec`). Simpan dulu di Notepad.

**Hasilnya:** Anda punya satu alamat panjang berakhiran `/exec`. Jika alamat itu dibuka di browser, muncul tulisan "API Absensi aktif".

---

## Catatan khusus Google Workspace Enterprise (baca sebelum Bagian 2e)

Karena Anda memakai Drive Enterprise, foto cukup disimpan di Drive (kuotanya besar, **Cloudflare R2 tidak diperlukan**, lewati `OPSIONAL-R2.md`). Tiga hal yang sebaiknya diatur:

1. **Pakai folder di Shared Drive (disarankan).** Foto di "My Drive" ikut akun pemiliknya. Jika orang itu keluar dari perusahaan, foto bisa ikut hilang. Caranya, **sebelum menjalankan `setup`**:
   - Di Google Drive buka **Shared drives**, buat folder `Foto Absensi`.
   - Buka folder itu, lihat alamat di browser: `https://drive.google.com/drive/folders/ABC123xyz`. Salin bagian **`ABC123xyz`** (setelah `/folders/`).
   - Di Apps Script > Project Settings > Script Properties, tambahkan `FOLDER_ID` dengan isi `ABC123xyz`.
   - Pastikan akun yang menjalankan `setup` dan men-deploy punya peran minimal **Content manager** di Shared Drive itu.
   Jika `FOLDER_ID` sudah diisi, `setup` memakai folder itu dan tidak membuat folder baru.
2. **Pakai akun khusus**, misalnya `absensi@perusahaan.com`, untuk membuat Sheets, Apps Script, dan deploy. Karena "Execute as: Me", semua foto dan data tercatat atas akun itu, bukan akun pribadi seseorang.
3. **Pilihan "Who has access: Anyone" bisa dimatikan oleh admin Google Workspace Anda.** Jika pilihan itu tidak muncul (hanya ada "Anyone within perusahaan"), website ini belum akan jalan, karena karyawan membukanya dari luar Google. Minta admin IT mengizinkan Web app dengan akses "Anyone", atau hubungi saya supaya saya sesuaikan rancangannya.

Karena ini data wajah (biometrik), sebaiknya beri tahu tim IT/HR dan pastikan sesuai kebijakan perusahaan.

---

## Bagian 3. Hubungkan website dengan petugas (±3 menit)

1. Di GitHub, buka `docs/config.js`.
2. Klik ikon **pensil** (Edit this file).
3. Ganti `GANTI_DENGAN_URL_WEB_APP_APPS_SCRIPT` dengan alamat `/exec` tadi. Pertahankan tanda kutip `'...'`. Hasil akhirnya:
   ```js
   API_URL: 'https://script.google.com/macros/s/AKfyc.../exec'
   ```
4. Klik **Commit changes**, lalu **Commit changes** sekali lagi.

---

## Bagian 4. Aktifkan website gratis (GitHub Pages) (±3 menit)

1. Di repo GitHub, klik **Settings** (menu paling kanan di atas).
2. Di menu kiri klik **Pages**.
3. Di **Build and deployment**, bagian **Source** pilih **Deploy from a branch**.
4. Di **Branch** pilih **main**, ubah folder dari `/(root)` menjadi **`/docs`**, lalu klik **Save**.
5. Tunggu 1 sampai 3 menit, lalu muat ulang halaman Settings > Pages.

**Hasilnya:** muncul tulisan "Your site is live at **https://NAMAANDA.github.io/absensi-wajah/**". Itu alamat yang Anda bagikan ke karyawan.

---

## Bagian 5. Pertama kali dipakai (±10 menit)

### Sebagai Admin
1. Buka alamat website. Login: username `admin`, password dari langkah 2d.
2. **Aktifkan Google Authenticator (wajib, sekali saja)**, lihat bagian "Login dengan Google Authenticator" di bawah.
3. Klik **Ganti password** (kanan atas), lalu ganti dengan yang baru.
4. Buka tab **Pengguna**. Isi nama lengkap, username (huruf kecil, mis. `budi`), password awal, peran **Karyawan**, lalu klik **Buat**.
5. Di baris karyawan itu klik **Daftar wajah**. Izinkan kamera, minta karyawan menghadap kamera di tempat terang, lalu klik **Ambil 3 sampel**.

   > Atau, lebih mudah: biarkan karyawan mendaftarkan wajahnya sendiri saat login pertama (lihat di bawah).

### Login dengan Google Authenticator (verifikasi 2 langkah)
Setiap login ada dua langkah: **password**, lalu **kode 6 angka** dari aplikasi di HP. Walaupun password bocor, orang lain tetap tidak bisa masuk tanpa HP Anda.

**Pertama kali (sekali saja):**
1. Pasang aplikasi **Google Authenticator** di HP (Play Store / App Store). Microsoft Authenticator atau Authy juga bisa.
2. Login dengan username dan password. Muncul layar **Aktifkan Google Authenticator** berisi gambar QR.
3. Di aplikasi: **+ (Tambah)** > **Pindai kode QR**, arahkan ke layar komputer. Akun "Absensi Wajah" muncul dengan angka 6 digit yang berganti tiap 30 detik. (Kalau tidak bisa memindai, pilih "Masukkan kunci setup" dan ketik kunci yang tertera di bawah QR.)
4. Ketik 6 angka itu di website, klik **Verifikasi**. Selesai.

**Login berikutnya:** isi username dan password, lalu buka aplikasi dan ketik kode 6 angka yang sedang tampil.

> **Penting:** karyawan baru sebaiknya langsung login dan mengaktifkan 2FA setelah akunnya dibuat. Selama belum, siapa pun yang tahu password awalnya bisa mendaftarkan HP-nya sendiri.

**HP hilang atau ganti HP?** Admin klik **Reset 2FA** di tab Pengguna pada baris orang itu. Saat login berikutnya ia diminta mendaftar ulang dengan HP baru.
**Admin sendiri kehilangan HP?** Di Apps Script > Project Settings > Script Properties tambah `RESET_TOTP_USERNAME` = `admin`, lalu jalankan fungsi **resetTotpDariEditor** (pilih di daftar fungsi > Run).

**Mengatur siapa yang wajib 2FA:** di Google Sheets tab **Config**, ubah `wajibTotp`:
- `semua` (bawaan): semua akun wajib
- `admin`: hanya admin yang wajib
- `tidak`: tidak dipaksakan (yang sudah mengaktifkan tetap diminta kode)

### Sebagai Karyawan (bisa dari HP)
1. Buka alamat website di Chrome atau Safari. **Jangan dari browser dalam aplikasi WhatsApp/Instagram**, karena kamera sering diblokir.
2. Login dengan username dan password dari admin, lalu masukkan kode 6 angka dari Google Authenticator (pertama kali: ikuti pengaturan di atas).
3. Jika wajah belum terdaftar, klik **Daftarkan wajah saya**.
4. Klik **Jam Masuk**, lalu hadapkan wajah. Setelah ada tulisan berhasil, absen tercatat dan foto masuk ke Drive.
5. Siang hari: **Mulai Istirahat**, lalu **Selesai Istirahat**. Sore: **Jam Pulang**. Tombol yang belum waktunya otomatis nonaktif.
6. Selesai, klik **Logout**.

### Melihat laporan (Admin)
- **Laporan**: total hadir, terlambat, cuti, alpha, jam kerja, dan istirahat per orang dalam sebulan. Tombol **Unduh CSV** membukanya di Excel.
- **Cuti**: setujui atau tolak pengajuan.
- **Detail & Foto**: pilih karyawan dan bulan, lalu klik tautan foto.

### Mengubah aturan jam
Buka Google Sheets, tab **Config**. Ubah nilai `jamMasuk` (mis. `08:00`), `toleransiMenit`, `hariKerja` (`1,2,3,4,5` artinya Senin sampai Jumat; Minggu = 0). Langsung berlaku tanpa deploy ulang.

---

## Bagian 6. Cara memperbarui di kemudian hari

- **Mengubah tampilan/website** (`docs/index.html`): edit file di GitHub, Commit. Website ikut berubah dalam 1 sampai 3 menit.
- **Sudah pernah memasang versi sebelum fitur 2FA?** Tempel `Code.gs` terbaru, jalankan fungsi `setup` sekali lagi (aman, tidak menghapus data; hanya menambah kolom 2FA dan pengaturan `wajibTotp`), lalu deploy versi baru seperti di bawah. Ganti juga `docs/index.html` di GitHub.
- **Mengubah `Code.gs`**: tempel kode baru ke Apps Script, Save, lalu **Deploy > Manage deployments > ikon pensil > Version: New version > Deploy**. URL tidak berubah, jadi `config.js` tidak perlu diedit.

---

## Cadangan data
Google Sheets menyimpan riwayat versi otomatis (**File > Version history**). Sebulan sekali, unduh sheet **Absensi** lewat **File > Download > .xlsx** sebagai arsip.

Butuh penyimpanan foto lebih lega? Lihat [`OPSIONAL-R2.md`](OPSIONAL-R2.md). Ada error? Lihat [`MASALAH-UMUM.md`](MASALAH-UMUM.md).
