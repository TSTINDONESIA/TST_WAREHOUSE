// Fungsi murni absensi (diuji di tests/absensi.test.js)
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';

const hmac = (s, key) => createHmac('sha256', key).update(s).digest('base64url');

export function buatToken(kantorId, ttlDetik, key, now = Date.now()) {
  const isi = `TSTA.${kantorId}.${now + ttlDetik * 1000}.${randomBytes(9).toString('base64url')}`;
  return `${isi}.${hmac(isi, key)}`;
}
export function bacaToken(token, key, now = Date.now()) {
  const p = String(token || '').split('.');
  if (p.length !== 5 || p[0] !== 'TSTA') return { err: 'QR tidak valid.' };
  const a = Buffer.from(hmac(p.slice(0, 4).join('.'), key)), b = Buffer.from(p[4]);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { err: 'QR tidak valid.' };
  if (now > Number(p[2])) return { err: 'QR kedaluwarsa. Scan QR yang terbaru.' };
  return { kantorId: p[1] };
}
export function jarak(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
// sampel: [{lat,lng,akurasi,waktu}]
export function cekLokasi(sampel, kantor, now = Date.now()) {
  if (!Array.isArray(sampel) || sampel.length < 3 || sampel.length > 10) return { err: 'Data GPS tidak lengkap.' };
  if (sampel.some((s) => ![s?.lat, s?.lng, s?.akurasi, s?.waktu].every(Number.isFinite) || s.akurasi <= 0)) return { err: 'Data GPS tidak valid.' };
  const s = sampel[sampel.length - 1];
  const hasil = { lat: s.lat, lng: s.lng, akurasi: Math.round(s.akurasi), jarak: Math.round(jarak(s, kantor)) };
  if (Math.abs(now - s.waktu) > 60000) return { ...hasil, err: 'Data lokasi usang atau jam HP tidak sesuai.' };
  if (s.akurasi > kantor.akurasiMaks) return { ...hasil, err: `Akurasi GPS ${hasil.akurasi} m, maksimal ${kantor.akurasiMaks} m.` };
  if (sampel.some((x) => jarak(x, s) > 100)) return { ...hasil, err: 'Posisi berubah tidak wajar.' };
  if (hasil.jarak > kantor.radius) return { ...hasil, err: `Di luar kantor: ${hasil.jarak} m (radius ${kantor.radius} m).` };
  return hasil;
}
// tanggal & menit-dalam-hari menurut zona kantor
export function waktuKantor(now, zona = 'Asia/Jakarta') {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  return { tanggal: `${p.year}-${p.month}-${p.day}`, menit: +p.hour * 60 + +p.minute };
}
// hp: laporan dari plugin Android. Catatan: APK yang dimodifikasi bisa memalsukannya.
export function cekPerangkat(hp, wajibApk) {
  if (!hp?.perangkat) return wajibApk ? 'Absensi hanya lewat aplikasi Android (APK).' : '';
  if (hp.mock) return 'Lokasi palsu (mock location) terdeteksi.';
  if (hp.root) return 'Perangkat ter-root.';
  if (hp.emulator) return 'Emulator tidak diizinkan.';
  return '';
}
