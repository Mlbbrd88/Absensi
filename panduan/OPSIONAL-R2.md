# OPSIONAL: Simpan foto di Cloudflare R2 (bukan Google Drive)

> **Anda tidak perlu ini** jika memakai Google Drive Enterprise (kuota besar). Berkas ini hanya disediakan kalau suatu hari ingin pindah penyimpanan. Default sistem sudah **Google Drive**.

R2 gratis 10 GB per bulan dan tanpa biaya egress. Cloudflare biasanya meminta metode pembayaran saat R2 diaktifkan, dan tampilan dashboard mereka bisa berubah.

## Cara kerja
Apps Script mengirim foto ke "Worker" kecil di Cloudflare. Worker menyimpannya ke R2 dan hanya mau melayani jika kunci rahasia cocok. Tautan foto untuk admin berlaku 10 menit saja.

## Langkah
1. Buat akun di https://dash.cloudflare.com. Menu **R2 Object Storage** > **Create bucket** > nama `foto-absensi`.
2. Menu **Workers & Pages** > **Create** > **Create Worker** > nama `absensi-foto` > **Deploy**. Klik **Edit code**, hapus isinya, tempel isi `cloudflare-worker/worker.js`, lalu **Deploy**.
3. Di Worker itu: **Settings > Bindings > Add > R2 bucket**. *Variable name* isi **`BUCKET`**, pilih bucket `foto-absensi`. Simpan.
4. **Settings > Variables and Secrets > Add**. *Type* **Secret**, *Name* **`SHARED_SECRET`**, *Value* isi kalimat acak yang panjang (minimal 32 karakter). Simpan dan **Deploy**.
5. Salin alamat Worker (berbentuk `https://absensi-foto.xxxx.workers.dev`).
6. Di Apps Script > Project Settings > Script Properties tambahkan tiga properti:
   - `STORAGE` = `r2`
   - `R2_WORKER_URL` = alamat Worker tadi
   - `R2_SECRET` = **isi yang sama persis** dengan `SHARED_SECRET`
7. Coba absen satu kali. Foto baru masuk ke R2. Foto lama di Drive tetap bisa dibuka.

Untuk kembali ke Drive, ubah `STORAGE` menjadi `drive` (atau hapus propertinya).
