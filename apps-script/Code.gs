/**
 * SISTEM ABSENSI WAJAH - BACKEND (Google Apps Script)
 * Database : Google Sheets (spreadsheet tempat script ini terpasang)
 * Foto     : Google Drive (folder dibuat otomatis oleh setup())
 * Gratis   : tidak memakai Google Cloud API berbayar sama sekali.
 *
 * LANGKAH: jalankan setup() sekali, lalu Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). Salin URL-nya ke API_URL di index.html.
 */

// ====== PENGATURAN RAHASIA TIDAK DITULIS DI KODE ======
// Isi lewat: Project Settings (ikon roda gigi) > Script Properties > Add script property
//   ADMIN_PASSWORD  (wajib, minimal 8 karakter; dihapus otomatis setelah setup)
//   ADMIN_USERNAME  (opsional, default: admin)
//   STORAGE         (opsional: "drive" = default, atau "r2" untuk Cloudflare R2)
//   R2_WORKER_URL   (hanya jika STORAGE=r2)  R2_SECRET (hanya jika STORAGE=r2)
// Dengan begitu kode ini aman diunggah ke GitHub.
// =======================================================

const TZ = Session.getScriptTimeZone();
const SESSION_TTL = 21600; // 6 jam (batas maksimum CacheService)
const SHEETS = {
  Users:   ['id', 'nama', 'username', 'passHash', 'salt', 'role', 'wajah', 'aktif', 'dibuat', 'totpSecret', 'totpAktif'],
  Absensi: ['tanggal', 'userId', 'nama', 'masuk', 'istirahatMulai', 'istirahatSelesai', 'pulang',
            'fotoMasuk', 'fotoIstirahatMulai', 'fotoIstirahatSelesai', 'fotoPulang', 'terlambat', 'skorWajah'],
  Cuti:    ['id', 'userId', 'nama', 'mulai', 'selesai', 'jenis', 'alasan', 'status', 'dibuat', 'diputuskanOleh'],
  Config:  ['kunci', 'nilai']
};
const DEFAULT_CONFIG = {
  jamMasuk: '08:00', toleransiMenit: '10', jamPulang: '17:00',
  ambangWajah: '0.5',          // makin kecil makin ketat (0.4 - 0.6 wajar)
  hariKerja: '1,2,3,4,5',      // 0=Minggu ... 6=Sabtu
  wajibTotp: 'semua'           // Google Authenticator wajib untuk: semua | admin | tidak (yang sudah mengaktifkan tetap wajib)
};

// ---------- SETUP (jalankan sekali) ----------
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEETS).forEach(function (name) {
    let sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.getRange(1, 1, 1, SHEETS[name].length).setValues([SHEETS[name]]).setFontWeight('bold');
    sh.getRange(2, 1, sh.getMaxRows() - 1, SHEETS[name].length).setNumberFormat('@'); // paksa teks agar jam/tanggal tidak berubah format
    sh.setFrozenRows(1);
  });
  const punya = rows('Config').map(function (r) { return r.kunci; });
  Object.keys(DEFAULT_CONFIG).forEach(function (k) { if (punya.indexOf(k) < 0) append('Config', { kunci: k, nilai: DEFAULT_CONFIG[k] }); });
  const props = PropertiesService.getScriptProperties();
  if (storageMode() === 'drive' && !props.getProperty('FOLDER_ID')) {
    props.setProperty('FOLDER_ID', DriveApp.createFolder('Foto Absensi').getId());
  }
  if (!rows('Users').some(function (u) { return u.role === 'admin'; })) {
    const pw = props.getProperty('ADMIN_PASSWORD');
    if (!pw || pw.length < 8) {
      throw new Error('Isi dulu Script Property ADMIN_PASSWORD (minimal 8 karakter): Project Settings > Script Properties > Add. Lalu jalankan setup lagi.');
    }
    const salt = Utilities.getUuid();
    append('Users', { id: uid(), nama: 'Administrator', username: (props.getProperty('ADMIN_USERNAME') || 'admin').toLowerCase(),
      passHash: hash(salt, pw), salt: salt, role: 'admin', wajah: '', aktif: 'Y', dibuat: nowStr() });
    props.deleteProperty('ADMIN_PASSWORD'); // password tidak disimpan lagi di mana pun
  }
  Logger.log('Setup selesai. Penyimpanan foto: ' + storageMode() +
    (props.getProperty('FOLDER_ID') ? ' | Folder: https://drive.google.com/drive/folders/' + props.getProperty('FOLDER_ID') : ''));
}

// ---------- ROUTER ----------
const PUBLIC_ACTIONS = { login: 1, login2: 1 };
const ADMIN_ACTIONS = { userList: 1, userBuat: 1, userUbah: 1, laporan: 1, cutiSemua: 1, cutiPutuskan: 1 };

function doGet() { return ContentService.createTextOutput('API Absensi aktif'); }

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    const fn = HANDLERS[req.action];
    if (!fn) throw new Error('Aksi tidak dikenal');
    let user = null;
    if (!PUBLIC_ACTIONS[req.action]) {
      user = sessionOf(req.token);
      if (!user) throw new Error('SESI_HABIS');
      if (ADMIN_ACTIONS[req.action] && user.role !== 'admin') throw new Error('Khusus admin');
    }
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try { out = { ok: true, data: fn(req, user) }; } finally { lock.releaseLock(); }
  } catch (err) {
    out = { ok: false, error: String(err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

const HANDLERS = {
  login: function (r) {
    const uname = String(r.username || '').trim().toLowerCase();
    const cache = CacheService.getScriptCache();
    const failKey = 'f_' + uname;
    if (Number(cache.get(failKey) || 0) >= 5) throw new Error('Terlalu banyak percobaan. Coba lagi 10 menit lagi.');
    const u = rows('Users').filter(function (x) { return x.username === uname; })[0];
    if (!u || u.aktif !== 'Y' || u.passHash !== hash(u.salt, String(r.password || ''))) {
      cache.put(failKey, String(Number(cache.get(failKey) || 0) + 1), 600);
      throw new Error('Username atau password salah');
    }
    if (butuhTotp(u)) {   // langkah 2: kode Google Authenticator (penghitung gagal TIDAK direset di sini)
      const tmp = Utilities.getUuid() + Utilities.getUuid();
      const mode = u.totpAktif === 'Y' ? 'kode' : 'setup';
      cache.put('p_' + tmp, JSON.stringify({ id: u.id, mode: mode }), 300);
      return { langkah: mode, tmp: tmp, username: u.username };
    }
    cache.remove(failKey);
    return mulaiSesi(u);
  },

  login2: function (r) {
    const cache = CacheService.getScriptCache();
    const raw = cache.get('p_' + r.tmp);
    if (!raw) throw new Error('Waktu verifikasi habis. Silakan login ulang.');
    const p = JSON.parse(raw);
    const u = findUser(p.id);
    const failKey = 'f_' + u.username;
    if (Number(cache.get(failKey) || 0) >= 5) { cache.remove('p_' + r.tmp); throw new Error('Terlalu banyak percobaan. Coba lagi 10 menit lagi.'); }
    if (p.mode === 'setup' && u.totpAktif === 'Y') { cache.remove('p_' + r.tmp); throw new Error('2FA sudah aktif. Silakan login ulang.'); }
    const kode = String(r.kode || '').replace(/\s/g, '');
    let secret = u.totpSecret;
    if (p.mode === 'setup') {
      secret = String(r.secret || '').toUpperCase();
      if (!/^[A-Z2-7]{32}$/.test(secret)) throw new Error('Kunci 2FA tidak valid');
    }
    if (!/^\d{6}$/.test(kode) || !secret || !verifyTotp(secret, kode, u.id)) {
      cache.put(failKey, String(Number(cache.get(failKey) || 0) + 1), 600);
      throw new Error('Kode salah atau kedaluwarsa');
    }
    cache.remove(failKey); cache.remove('p_' + r.tmp);
    if (p.mode === 'setup') update('Users', u._row, { totpSecret: secret, totpAktif: 'Y' });
    return mulaiSesi(u);
  },

  logout: function (r) { CacheService.getScriptCache().remove('s_' + r.token); return true; },

  me: function (r, user) {
    const u = findUser(user.id);
    return { user: pubUser(u), config: pubConfig() };
  },

  gantiPassword: function (r, user) {
    const u = findUser(user.id);
    if (u.passHash !== hash(u.salt, String(r.lama || ''))) throw new Error('Password lama salah');
    if (String(r.baru || '').length < 8) throw new Error('Password baru minimal 8 karakter');
    const salt = Utilities.getUuid();
    update('Users', u._row, { salt: salt, passHash: hash(salt, r.baru) });
    return true;
  },

  daftarWajah: function (r, user) {
    const targetId = user.role === 'admin' && r.userId ? r.userId : user.id;
    const u = findUser(targetId);
    if (user.role !== 'admin' && u.wajah) throw new Error('Wajah sudah terdaftar. Minta admin untuk mereset.');
    const d = r.descriptors;
    if (!Array.isArray(d) || d.length < 1 || d.length > 5 || !d.every(validDesc)) throw new Error('Data wajah tidak valid');
    update('Users', u._row, { wajah: JSON.stringify(d) });
    return true;
  },

  absen: function (r, user) {
    if (user.role !== 'user') throw new Error('Admin tidak melakukan absensi');
    const tipe = r.tipe;
    if (['masuk', 'istirahatMulai', 'istirahatSelesai', 'pulang'].indexOf(tipe) < 0) throw new Error('Jenis absen tidak valid');
    const u = findUser(user.id);
    if (!u.wajah) throw new Error('Wajah belum terdaftar');
    if (!validDesc(r.descriptor)) throw new Error('Data wajah tidak valid');
    const cfg = config();
    const dist = Math.min.apply(null, JSON.parse(u.wajah).map(function (s) { return euclid(s, r.descriptor); }));
    if (dist > Number(cfg.ambangWajah)) throw new Error('Wajah tidak cocok (skor ' + dist.toFixed(2) + ')');

    const today = dateStr(new Date());
    if (onLeave(u.id, today)) throw new Error('Anda sedang cuti hari ini');
    let row = rows('Absensi').filter(function (a) { return a.tanggal === today && a.userId === u.id; })[0];
    const t = row || {};
    if (tipe === 'masuk' && row) throw new Error('Sudah absen masuk hari ini');
    if (tipe !== 'masuk' && !row) throw new Error('Belum absen masuk');
    if (tipe === 'istirahatMulai' && (t.istirahatMulai || t.pulang)) throw new Error('Tidak bisa memulai istirahat');
    if (tipe === 'istirahatSelesai' && (!t.istirahatMulai || t.istirahatSelesai)) throw new Error('Belum mulai istirahat / sudah selesai');
    if (tipe === 'pulang' && (t.pulang || (t.istirahatMulai && !t.istirahatSelesai))) throw new Error('Sudah pulang atau istirahat belum diselesaikan');

    const now = new Date();
    const jam = Utilities.formatDate(now, TZ, 'HH:mm:ss');
    const fotoUrl = simpanFoto(r.foto, u, today, tipe);
    const fotoKey = { masuk: 'fotoMasuk', istirahatMulai: 'fotoIstirahatMulai', istirahatSelesai: 'fotoIstirahatSelesai', pulang: 'fotoPulang' }[tipe];
    if (tipe === 'masuk') {
      const batas = toMin(cfg.jamMasuk + ':00') + Number(cfg.toleransiMenit);
      append('Absensi', { tanggal: today, userId: u.id, nama: u.nama, masuk: jam, fotoMasuk: fotoUrl,
        terlambat: toMin(jam) > batas ? 'Ya' : 'Tidak', skorWajah: dist.toFixed(3) });
    } else {
      const patch = {}; patch[tipe] = jam; patch[fotoKey] = fotoUrl;
      update('Absensi', row._row, patch);
    }
    return hariIni(u.id);
  },

  hariIni: function (r, user) { return hariIni(user.id); },

  riwayat: function (r, user) {
    const userId = user.role === 'admin' && r.userId ? r.userId : user.id;
    const bulan = r.bulan || dateStr(new Date()).slice(0, 7);
    const list = rows('Absensi').filter(function (a) { return a.userId === userId && a.tanggal.indexOf(bulan) === 0; })
      .sort(function (a, b) { return a.tanggal < b.tanggal ? 1 : -1; }).map(stripRow).map(fotoLinks);
    return { bulan: bulan, rows: list, ringkasan: ringkas(userId, bulan, config()) };
  },

  cutiAjukan: function (r, user) {
    if (user.role !== 'user') throw new Error('Hanya untuk karyawan');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.mulai) || !/^\d{4}-\d{2}-\d{2}$/.test(r.selesai)) throw new Error('Tanggal tidak valid');
    if (r.selesai < r.mulai) throw new Error('Tanggal selesai sebelum tanggal mulai');
    if (!String(r.alasan || '').trim()) throw new Error('Alasan wajib diisi');
    append('Cuti', { id: uid(), userId: user.id, nama: user.nama, mulai: r.mulai, selesai: r.selesai,
      jenis: String(r.jenis || 'Cuti Tahunan').slice(0, 40), alasan: String(r.alasan).slice(0, 300), status: 'Menunggu', dibuat: nowStr(), diputuskanOleh: '' });
    return true;
  },

  cutiSaya: function (r, user) {
    return rows('Cuti').filter(function (c) { return c.userId === user.id; }).reverse().map(stripRow);
  },

  cutiSemua: function () { return rows('Cuti').reverse().map(stripRow); },

  cutiPutuskan: function (r, user) {
    if (['Disetujui', 'Ditolak'].indexOf(r.keputusan) < 0) throw new Error('Keputusan tidak valid');
    const c = rows('Cuti').filter(function (x) { return x.id === r.id; })[0];
    if (!c) throw new Error('Pengajuan tidak ditemukan');
    update('Cuti', c._row, { status: r.keputusan, diputuskanOleh: user.nama });
    return true;
  },

  userList: function () {
    return rows('Users').map(function (u) { const p = pubUser(u); p.username = u.username; p.aktif = u.aktif === 'Y'; return p; });
  },

  userBuat: function (r) {
    const uname = String(r.username || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(uname)) throw new Error('Username 3-30 karakter (huruf kecil, angka, . _ -)');
    if (String(r.password || '').length < 8) throw new Error('Password minimal 8 karakter');
    if (!String(r.nama || '').trim()) throw new Error('Nama wajib diisi');
    if (rows('Users').some(function (u) { return u.username === uname; })) throw new Error('Username sudah dipakai');
    const salt = Utilities.getUuid();
    const id = uid();
    append('Users', { id: id, nama: String(r.nama).trim(), username: uname, passHash: hash(salt, r.password), salt: salt,
      role: r.role === 'admin' ? 'admin' : 'user', wajah: '', aktif: 'Y', dibuat: nowStr() });
    return { id: id };
  },

  userUbah: function (r, user) {
    const u = findUser(r.id);
    const patch = {};
    if (typeof r.aktif === 'boolean') {
      if (u.id === user.id && !r.aktif) throw new Error('Tidak bisa menonaktifkan akun sendiri');
      patch.aktif = r.aktif ? 'Y' : 'N';
    }
    if (r.passwordBaru) {
      if (String(r.passwordBaru).length < 8) throw new Error('Password minimal 8 karakter');
      patch.salt = Utilities.getUuid(); patch.passHash = hash(patch.salt, r.passwordBaru);
    }
    if (r.resetWajah) patch.wajah = '';
    if (r.resetTotp) { patch.totpSecret = ''; patch.totpAktif = ''; }
    if (r.nama) patch.nama = String(r.nama).trim();
    update('Users', u._row, patch);
    return true;
  },

  laporan: function (r) {
    const bulan = r.bulan || dateStr(new Date()).slice(0, 7);
    const cfg = config();
    const list = rows('Users').filter(function (u) { return u.role === 'user' && u.aktif === 'Y'; }).map(function (u) {
      const s = ringkas(u.id, bulan, cfg); s.userId = u.id; s.nama = u.nama; return s;
    });
    return { bulan: bulan, hariKerjaSebulan: workdays(bulan, cfg, false).length, rows: list };
  }
};

// ---------- LOGIKA ----------
function hariIni(userId) {
  const today = dateStr(new Date());
  const row = rows('Absensi').filter(function (a) { return a.tanggal === today && a.userId === userId; })[0];
  return { tanggal: today, absen: row ? stripRow(row) : null, cuti: onLeave(userId, today) };
}

function ringkas(userId, bulan, cfg) {
  const list = rows('Absensi').filter(function (a) { return a.userId === userId && a.tanggal.indexOf(bulan) === 0; });
  let kerja = 0, istirahat = 0, terlambat = 0;
  list.forEach(function (a) {
    if (a.terlambat === 'Ya') terlambat++;
    let ist = 0;
    if (a.istirahatMulai && a.istirahatSelesai) ist = toMin(a.istirahatSelesai) - toMin(a.istirahatMulai);
    istirahat += ist;
    if (a.masuk && a.pulang) kerja += Math.max(0, toMin(a.pulang) - toMin(a.masuk) - ist);
  });
  const todayS = dateStr(new Date());
  const hariKerja = workdays(bulan, cfg, false);
  const sudahLewat = hariKerja.filter(function (d) { return d <= todayS; });
  const cutiSet = {};
  rows('Cuti').filter(function (c) { return c.userId === userId && c.status === 'Disetujui'; }).forEach(function (c) {
    hariKerja.forEach(function (d) { if (d >= c.mulai && d <= c.selesai) cutiSet[d] = 1; });
  });
  const cutiTotal = Object.keys(cutiSet).length;
  const cutiLalu = Object.keys(cutiSet).filter(function (d) { return d <= todayS; }).length;
  return { hadir: list.length, terlambat: terlambat, cuti: cutiTotal,
    alpha: Math.max(0, sudahLewat.length - list.length - cutiLalu),
    menitKerja: kerja, menitIstirahat: istirahat, hariKerja: hariKerja.length };
}

function workdays(bulan, cfg, onlyPast) {
  const y = Number(bulan.slice(0, 4)), m = Number(bulan.slice(5, 7));
  const set = String(cfg.hariKerja).split(',').map(Number);
  const out = [], last = new Date(y, m, 0).getDate();
  for (let d = 1; d <= last; d++) {
    const dt = new Date(y, m - 1, d, 12);
    if (set.indexOf(dt.getDay()) >= 0) out.push(dateStr(dt));
  }
  return out;
}

function onLeave(userId, day) {
  return rows('Cuti').some(function (c) { return c.userId === userId && c.status === 'Disetujui' && day >= c.mulai && day <= c.selesai; });
}

function storageMode() { return PropertiesService.getScriptProperties().getProperty('STORAGE') === 'r2' ? 'r2' : 'drive'; }

// Simpan foto ke Cloudflare R2 lewat Worker (mode opsional)
function simpanKeR2(bytes, u, day, tipe) {
  const p = PropertiesService.getScriptProperties();
  const base = p.getProperty('R2_WORKER_URL'), secret = p.getProperty('R2_SECRET');
  if (!base || !secret) throw new Error('Penyimpanan R2 belum dikonfigurasi (R2_WORKER_URL / R2_SECRET)');
  const key = day.slice(0, 7) + '/' + day + '_' + u.nama.replace(/[^\w]+/g, '_') + '_' + tipe + '_' + Utilities.getUuid().slice(0, 6) + '.jpg';
  const res = UrlFetchApp.fetch(base.replace(/\/$/, '') + '/upload', {
    method: 'post', contentType: 'image/jpeg', payload: bytes, headers: { 'X-Auth': secret, 'X-Key': key }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Gagal menyimpan foto ke R2 (kode ' + res.getResponseCode() + ')');
  return 'r2:' + key;
}
// Tautan foto R2 berlaku 10 menit (ditandatangani HMAC); tautan Drive dikembalikan apa adanya
function fotoUrl(v) {
  if (!v || v.indexOf('r2:') !== 0) return v;
  const p = PropertiesService.getScriptProperties();
  const key = v.slice(3), exp = Math.floor(Date.now() / 1000) + 600;
  const sig = hex(Utilities.computeHmacSha256Signature(key + '|' + exp, p.getProperty('R2_SECRET')));
  return p.getProperty('R2_WORKER_URL').replace(/\/$/, '') + '/foto/' + key + '?exp=' + exp + '&sig=' + sig;
}
function fotoLinks(row) {
  ['fotoMasuk', 'fotoIstirahatMulai', 'fotoIstirahatSelesai', 'fotoPulang'].forEach(function (k) { row[k] = fotoUrl(row[k]); });
  return row;
}
function hex(bytes) { return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join(''); }

function simpanFoto(dataUrl, u, day, tipe) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Foto tidak valid');
  const bytes = Utilities.base64Decode(m[1]);
  if (bytes.length > 700000) throw new Error('Ukuran foto terlalu besar');
  if (storageMode() === 'r2') return simpanKeR2(bytes, u, day, tipe);
  const root = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER_ID'));
  const bulan = day.slice(0, 7);
  const it = root.getFoldersByName(bulan);
  const folder = it.hasNext() ? it.next() : root.createFolder(bulan);
  const name = day + '_' + u.nama.replace(/[^\w]+/g, '_') + '_' + tipe + '.jpg';
  const file = folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', name));
  return 'https://drive.google.com/file/d/' + file.getId() + '/view';
}

// ---------- 2FA: GOOGLE AUTHENTICATOR (TOTP, RFC 6238) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function sgn(b) { return b > 127 ? b - 256 : b; }
function base32Decode(s) {
  let bits = 0, val = 0; const out = [];
  for (let i = 0; i < s.length; i++) {
    const idx = B32.indexOf(s.charAt(i)); if (idx < 0) continue;
    val = (val << 5) | idx; bits += 5;
    if (bits >= 8) { out.push(sgn((val >>> (bits - 8)) & 255)); bits -= 8; val &= (1 << bits) - 1; }
  }
  return out;
}
function totpAt(secret, step) {
  const msg = [0, 0, 0, 0, (step >>> 24) & 255, (step >>> 16) & 255, (step >>> 8) & 255, step & 255].map(sgn);
  const mac = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, msg, base32Decode(secret));
  const o = mac[19] & 15;
  const bin = ((mac[o] & 127) << 24) | ((mac[o + 1] & 255) << 16) | ((mac[o + 2] & 255) << 8) | (mac[o + 3] & 255);
  return ('000000' + (bin % 1000000)).slice(-6);
}
// Toleransi +-30 detik untuk selisih jam HP; kode yang sama tidak bisa dipakai dua kali
function verifyTotp(secret, kode, userId) {
  const step = Math.floor(Date.now() / 30000), cache = CacheService.getScriptCache();
  for (let d = -1; d <= 1; d++) {
    if (totpAt(secret, step + d) === kode) {
      const k = 'u_' + userId + '_' + (step + d);
      if (cache.get(k)) return false;
      cache.put(k, '1', 120);
      return true;
    }
  }
  return false;
}
function butuhTotp(u) {
  const mode = config().wajibTotp;
  return u.totpAktif === 'Y' || mode === 'semua' || (mode === 'admin' && u.role === 'admin');
}
function mulaiSesi(u) {
  const token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('s_' + token, JSON.stringify({ id: u.id, nama: u.nama, role: u.role, username: u.username }), SESSION_TTL);
  return { token: token, user: pubUser(u), config: pubConfig() };
}
// Darurat (mis. admin kehilangan HP): isi Script Property RESET_TOTP_USERNAME lalu jalankan fungsi ini dari editor
function resetTotpDariEditor() {
  const props = PropertiesService.getScriptProperties();
  const uname = String(props.getProperty('RESET_TOTP_USERNAME') || '').toLowerCase();
  const u = rows('Users').filter(function (x) { return x.username === uname; })[0];
  if (!u) throw new Error('Isi Script Property RESET_TOTP_USERNAME dengan username yang benar');
  update('Users', u._row, { totpSecret: '', totpAktif: '' });
  props.deleteProperty('RESET_TOTP_USERNAME');
  Logger.log('2FA direset untuk ' + uname + '. Pengguna akan mendaftar ulang saat login berikutnya.');
}

// ---------- UTIL ----------
function sessionOf(token) {
  if (!token) return null;
  const s = CacheService.getScriptCache().get('s_' + token);
  if (!s) return null;
  const u = JSON.parse(s);
  const cur = findUserSafe(u.id);
  return cur && cur.aktif === 'Y' ? u : null;
}
function pubUser(u) { return { id: u.id, nama: u.nama, role: u.role, punyaWajah: !!u.wajah, totp: u.totpAktif === 'Y' }; }
function pubConfig() { const c = config(); return { jamMasuk: c.jamMasuk, jamPulang: c.jamPulang, toleransiMenit: c.toleransiMenit, ambangWajah: c.ambangWajah }; }
function config() {
  const c = {}; Object.keys(DEFAULT_CONFIG).forEach(function (k) { c[k] = DEFAULT_CONFIG[k]; });
  rows('Config').forEach(function (r) { if (r.kunci) c[r.kunci] = String(r.nilai); });
  return c;
}
function findUserSafe(id) { return rows('Users').filter(function (u) { return u.id === id; })[0]; }
function findUser(id) { const u = findUserSafe(id); if (!u) throw new Error('Pengguna tidak ditemukan'); return u; }
function validDesc(d) { return Array.isArray(d) && d.length === 128 && d.every(function (n) { return typeof n === 'number' && isFinite(n); }); }
function euclid(a, b) { let s = 0; for (let i = 0; i < 128; i++) { const x = a[i] - b[i]; s += x * x; } return Math.sqrt(s); }
function toMin(t) { const p = String(t).split(':'); return Number(p[0]) * 60 + Number(p[1]) + Number(p[2] || 0) / 60; }
function dateStr(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
function nowStr() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function uid() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function hash(salt, pw) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + pw, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function stripRow(o) { const c = {}; Object.keys(o).forEach(function (k) { if (k !== '_row') c[k] = o[k]; }); return c; }

function rows(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('Sheet ' + name + ' belum ada. Jalankan setup() dulu.');
  const v = sh.getDataRange().getValues();
  const head = v[0], out = [];
  for (let i = 1; i < v.length; i++) {
    if (v[i][0] === '' && v[i][1] === '') continue;
    const o = { _row: i + 1 };
    head.forEach(function (h, j) { o[h] = v[i][j] === null || v[i][j] === undefined ? '' : String(v[i][j]); });
    out.push(o);
  }
  return out;
}
function append(name, obj) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  const cols = SHEETS[name];
  const rowNum = sh.getLastRow() + 1;
  sh.getRange(rowNum, 1, 1, cols.length).setNumberFormat('@')
    .setValues([cols.map(function (c) { return obj[c] === undefined ? '' : obj[c]; })]);
}
function update(name, rowNum, patch) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  const cols = SHEETS[name];
  Object.keys(patch).forEach(function (k) {
    const i = cols.indexOf(k);
    if (i >= 0) sh.getRange(rowNum, i + 1).setNumberFormat('@').setValue(patch[k]);
  });
}
