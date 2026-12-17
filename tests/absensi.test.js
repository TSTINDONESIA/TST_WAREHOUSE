import test from 'node:test';
import assert from 'node:assert';
import { buatToken, bacaToken, cekLokasi, waktuKantor } from '../functions/absensiCore.js';

test('token QR: sah, kedaluwarsa, dipalsukan', () => {
  const t = buatToken('k1', 30, 'kunci', 1000);
  assert.equal(bacaToken(t, 'kunci', 2000).kantorId, 'k1');
  assert.match(bacaToken(t, 'kunci', 40000).err, /kedaluwarsa/);
  assert.match(bacaToken(t.replace('k1', 'k2'), 'kunci', 2000).err, /tidak valid/);
});
test('lokasi: radius dan akurasi', () => {
  const k = { lat: -6.2, lng: 106.8, radius: 50, akurasiMaks: 30 };
  const s = (lat, akurasi = 10) => Array(3).fill({ lat, lng: 106.8, akurasi, waktu: 1000 });
  assert.equal(cekLokasi(s(-6.2), k, 1000).err, undefined);
  assert.match(cekLokasi(s(-6.21), k, 1000).err, /luar/);
  assert.match(cekLokasi(s(-6.2, 80), k, 1000).err, /Akurasi/);
});
test('tanggal mengikuti WIB', () => {
  assert.deepEqual(waktuKantor(Date.UTC(2026, 0, 1, 18, 30)), { tanggal: '2026-01-02', menit: 90 });
});

test('perangkat: mock ditolak, web ditolak bila wajib APK', async () => {
  const { cekPerangkat } = await import('../functions/absensiCore.js');
  assert.match(cekPerangkat({ perangkat: 'a', mock: true }, true), /palsu/);
  assert.match(cekPerangkat({}, true), /APK/);
  assert.equal(cekPerangkat({ perangkat: 'a' }, true), '');
});
