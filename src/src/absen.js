// Absensi tanpa Cloud Functions (paket Spark). Penjaga sebenarnya adalah database.rules.json;
// pemeriksaan di sini hanya supaya pesan gagalnya jelas.
import { ref, get, set, update, push, onValue, serverTimestamp } from 'firebase/database';
import { db } from './firebase.js';

export const waktuServer = () => new Promise((ok) => onValue(ref(db, '.info/serverTimeOffset'), (s) => ok(Date.now() + (s.val() || 0)), { onlyOnce: true }));
export const tanggalWib = (t) => new Date(t + 7 * 36e5).toISOString().slice(0, 10);
const baca = async (p) => (await get(ref(db, p))).val();

export function jarak(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

// dipanggil layar QR admin: ganti token, simpan token sebelumnya sebagai cadangan singkat
export async function buatQr(kantorId, lama) {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
  const isi = { token, waktu: serverTimestamp(), tanggal: tanggalWib(await waktuServer()) };
  if (lama) Object.assign(isi, { lama: lama.token, lamaWaktu: lama.waktu });
  await set(ref(db, 'absensi/qr/' + kantorId), isi);
  return { token, waktu: (await baca(`absensi/qr/${kantorId}/waktu`)), teks: `TSTA.${kantorId}.${token}` };
}

export async function absen({ uid, profile, qr, sampel, jenis, hp }) {
  const now = await waktuServer();
  let posisi = {};
  const tolak = async (alasan) => {
    await set(push(ref(db, 'absensi/log')), { uid, nama: profile.nama, jenis, alasan, waktu: serverTimestamp(), ...posisi }).catch(() => {});
    await set(push(ref(db, 'notifRole/admin')), { judul: 'Absensi ditolak', pesan: `${profile.nama}: ${alasan}`.slice(0, 600), waktu: now, dari: uid }).catch(() => {});
    throw new Error(alasan);
  };
  const [awalan, kantorId, token] = String(qr || '').split('.');
  if (awalan !== 'TSTA' || !/^[-_A-Za-z0-9]+$/.test(kantorId || '') || !token) await tolak('QR tidak valid.');
  const k = await baca('absensi/kantor/' + kantorId);
  if (!k || !k.aktif) await tolak('Kantor tidak aktif.');
  if (profile.kantorId && profile.kantorId !== kantorId) await tolak('QR bukan untuk lokasi kerja Anda.');
  if (k.wajibApk && !hp?.perangkat) await tolak('Absensi hanya lewat aplikasi Android (APK).');
  if (hp?.mock) await tolak('Lokasi palsu (mock location) terdeteksi.');
  if (hp?.root) await tolak('Perangkat ter-root.');
  if (hp?.emulator) await tolak('Emulator tidak diizinkan.');

  const s = sampel[sampel.length - 1];
  posisi = { lat: s.lat, lng: s.lng, akurasi: Math.round(s.akurasi), jarak: Math.round(jarak(s, k)) };
  if (s.akurasi > k.akurasiMaks) await tolak(`Akurasi GPS ${posisi.akurasi} m, maksimal ${k.akurasiMaks} m.`);
  if (sampel.some((x) => jarak(x, s) > 100)) await tolak('Posisi berubah tidak wajar.');
  if (posisi.jarak > k.radius) await tolak(`Di luar kantor: ${posisi.jarak} m (radius ${k.radius} m).`);

  // satu akun terkunci ke satu HP
  const perangkat = hp?.perangkat ? String(hp.perangkat) : null;
  if (perangkat) {
    const terikat = await baca('absensi/perangkat/' + uid);
    if (!terikat) await set(ref(db, 'absensi/perangkat/' + uid), perangkat);
    else if (terikat !== perangkat) await tolak('HP berbeda dari yang terdaftar. Minta admin reset.');
  }

  let tanggal = tanggalWib(now);
  let ada = await baca(`absensi/catatan/${uid}/${tanggal}`);
  // pulang lewat tengah malam: tutup absen masuk kemarin (maksimal 24 jam)
  if (jenis === 'pulang' && !ada?.masuk) {
    const kemarin = tanggalWib(now - 864e5);
    const lama = await baca(`absensi/catatan/${uid}/${kemarin}`);
    if (lama?.masuk && !lama.pulang && now - lama.masuk.waktu <= 864e5) { tanggal = kemarin; ada = lama; }
  }
  if (jenis === 'masuk' && ada?.masuk) await tolak('Anda sudah check-in hari ini.');
  if (jenis === 'pulang' && !ada?.masuk) await tolak('Belum check-in hari ini.');
  if (jenis === 'pulang' && ada.pulang) await tolak('Anda sudah check-out hari ini.');

  const data = { waktu: serverTimestamp(), kantorId, kantor: k.nama, token, ...posisi, ...(perangkat && { perangkat }) };
  const path = `absensi/catatan/${uid}/${tanggal}`;
  try {
    await update(ref(db, path), jenis === 'masuk' ? { nama: profile.nama, masuk: data } : { pulang: data });
  } catch {
    await tolak('Ditolak server: QR kedaluwarsa atau data tidak cocok. Scan QR terbaru.');
  }
  await set(push(ref(db, 'audit')), { uid, aksi: 'absen_' + jenis, detail: `${profile.nama} @ ${k.nama}`, waktu: now }).catch(() => {});
  return { nama: profile.nama, tanggal, id: `${tanggal}-${uid.slice(0, 6)}-${jenis}`, ...data, waktu: await baca(`${path}/${jenis}/waktu`) };
}
