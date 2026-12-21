// Worker perantara: Apps Script -> Cloudflare R2 (penyimpanan foto absensi)
// Dua tugas saja:
//   POST /upload      : simpan foto (hanya jika kunci rahasia benar)
//   GET  /foto/<key>  : tampilkan foto (hanya jika tautan bertanda tangan & belum kedaluwarsa)
// Pengaturan di Cloudflare: binding R2 bernama BUCKET, dan secret SHARED_SECRET.

const KEY_RE = /^\d{4}-\d{2}\/[\w.\-]{3,120}\.jpg$/;

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);

    if (req.method === 'POST' && url.pathname === '/upload') {
      if (!env.SHARED_SECRET || !safeEqual(req.headers.get('X-Auth') || '', env.SHARED_SECRET)) return new Response('Forbidden', { status: 403 });
      const key = req.headers.get('X-Key') || '';
      if (!KEY_RE.test(key)) return new Response('Nama file tidak valid', { status: 400 });
      const body = await req.arrayBuffer();
      if (body.byteLength === 0 || body.byteLength > 700000) return new Response('Ukuran foto tidak valid', { status: 413 });
      await env.BUCKET.put(key, body, { httpMetadata: { contentType: 'image/jpeg' } });
      return new Response('ok');
    }

    if (req.method === 'GET' && url.pathname.startsWith('/foto/')) {
      const key = decodeURIComponent(url.pathname.slice(6));
      const exp = url.searchParams.get('exp') || '';
      const sig = url.searchParams.get('sig') || '';
      if (!KEY_RE.test(key) || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return new Response('Tautan kedaluwarsa', { status: 403 });
      if (!env.SHARED_SECRET || !safeEqual(sig, await hmacHex(env.SHARED_SECRET, key + '|' + exp))) return new Response('Forbidden', { status: 403 });
      const obj = await env.BUCKET.get(key);
      if (!obj) return new Response('Tidak ditemukan', { status: 404 });
      return new Response(obj.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=300' } });
    }

    return new Response('Worker foto absensi aktif');
  }
};
