import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getDatabase } from 'firebase-admin/database';
import { randomBytes } from 'node:crypto';
import { buatToken, bacaToken, cekLokasi, cekPerangkat, waktuKantor } from './absensiCore.js';

const opt = { region: 'asia-southeast1' };
const baca = async (p) => (await getDatabase().ref(p).get()).val();
const gagal = (m) => new HttpsError('failed-precondition', m);

async function pengguna(req) {
  const uid = req.auth?.uid;
  const p = uid && (await baca('users/' + uid));
  if (!p || p.aktif !== true) throw new HttpsError('permission-denied', 'Akun tidak aktif.');
  return { uid, ...p };
}
async function rahasia() {
  const r = await getDatabase().ref('absensiRahasia').transaction((v) => v || randomBytes(32).toString('hex'));
  return r.snapshot.val();
}

export const qrAbsen = onCall(opt, async (req) => {
  if ((await pengguna(req)).role !== 'admin') throw new HttpsError('permission-denied', 'Hanya admin.');
  const id = String(req.data?.kantorId || '');
  const k = /^[-_A-Za-z0-9]+$/.test(id) && (await baca('absensi/kantor/' + id));
  if (!k || !k.aktif) throw gagal('Kantor tidak aktif.');
  const ttl = k.ttl || 30;
  return { token: buatToken(id, ttl, await rahasia()), ttl };
});

export const absen = onCall(opt, async (req) => {
  const u = await pengguna(req);
  const { token, sampel, jenis, hp } = req.data || {};
  if (!['masuk', 'pulang'].includes(jenis)) throw gagal('Jenis absensi tidak valid.');
  const db = getDatabase(), now = Date.now();
  let lok = {};
  const tolak = async (alasan) => {
    await db.ref('absensi/log').push({ uid: u.uid, nama: u.nama, jenis, alasan, waktu: now, ...lok });
    await db.ref('notifRole/admin').push({ judul: 'Absensi ditolak', pesan: `${u.nama}: ${alasan}`, waktu: now, dari: u.uid });
    throw gagal(alasan);
  };
  const t = bacaToken(token, await rahasia(), now);
  if (t.err) await tolak(t.err);
  const k = await baca('absensi/kantor/' + t.kantorId);
  if (!k || !k.aktif) await tolak('Kantor tidak aktif.');
  if (u.kantorId && u.kantorId !== t.kantorId) await tolak('QR bukan untuk lokasi kerja Anda.');
  const curang = cekPerangkat(hp, k.wajibApk);
  if (curang) await tolak(curang);
  // kunci satu akun ke satu HP (hanya APK)
  if (hp?.perangkat) {
    const ikat = await db.ref('absensi/perangkat/' + u.uid).transaction((v) => v || String(hp.perangkat));
    if (ikat.snapshot.val() !== String(hp.perangkat)) await tolak('HP berbeda dari yang terdaftar. Minta admin reset.');
  }
  const { err, ...posisi } = cekLokasi(sampel, k, now);
  lok = posisi;
  if (err) await tolak(err);

  let { tanggal } = waktuKantor(now, k.zona);
  // pulang lewat tengah malam: tutup absen masuk kemarin (maksimal 24 jam)
  if (jenis === 'pulang' && !(await baca(`absensi/catatan/${u.uid}/${tanggal}/masuk`))) {
    const kemarin = waktuKantor(now - 864e5, k.zona).tanggal;
    const lama = await baca(`absensi/catatan/${u.uid}/${kemarin}`);
    if (lama?.masuk && !lama.pulang && now - lama.masuk.waktu <= 864e5) tanggal = kemarin;
  }
  const data = { waktu: now, kantorId: t.kantorId, kantor: k.nama, ...posisi };
  const ref = db.ref(`absensi/catatan/${u.uid}/${tanggal}`);
  let alasan = '';
  // transaksi: mencegah check-in / check-out ganda walau dikirim bersamaan
  const r = await ref.transaction((v) => {
    alasan = '';
    if (jenis === 'masuk') {
      if (v?.masuk) { alasan = 'Anda sudah check-in hari ini.'; return v; }
      return { nama: u.nama, masuk: data };
    }
    if (!v?.masuk) { alasan = 'Belum check-in hari ini.'; return v; }
    if (v.pulang) { alasan = 'Anda sudah check-out hari ini.'; return v; }
    return { ...v, pulang: data };
  });
  if (!r.committed || alasan) await tolak(alasan || 'Gagal menyimpan, coba lagi.');
  await db.ref('audit').push({ uid: u.uid, aksi: 'absen_' + jenis, detail: `${u.nama} @ ${k.nama}`, waktu: now });
  return { nama: u.nama, tanggal, jenis, id: `${tanggal}-${u.uid.slice(0, 6)}-${jenis}`, ...data };
});
