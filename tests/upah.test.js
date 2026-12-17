import test from 'node:test';
import assert from 'node:assert';
import { upah } from '../src/upah.js';

const kerja = (menit) => ({ masuk: { waktu: 0 }, pulang: { waktu: menit * 60000 } });
test('lembur setelah 12 jam, dibulatkan ke atas', () => {
  assert.equal(upah(kerja(720), '2026-12-17').lembur, 0);
  assert.equal(upah(kerja(721), '2026-12-17').lembur, 15000);
  assert.equal(upah(kerja(840), '2026-12-19').lembur, 30000); // Sabtu sama seperti hari biasa
});
test('Minggu tetap 200.000 sejak absen masuk', () => {
  assert.deepEqual(upah({ masuk: { waktu: 0 } }, '2026-12-20'), { jam: 0, lembur: 0, minggu: 200000 });
});

test('tanggal merah dibayar seperti Minggu', () => {
  assert.equal(upah({ masuk: { waktu: 0 } }, '2026-12-25', { '2026-12-25': 'Natal' }).minggu, 200000);
});

test('daftar 2027: 26 tanggal, cuti bersama ikut dibayar', async () => {
  const { LIBUR_2027 } = await import('../src/libur2027.js');
  assert.equal(Object.keys(LIBUR_2027).length, 26);
  assert.equal(upah({ masuk: { waktu: 0 } }, '2027-03-15', LIBUR_2027).minggu, 200000);
});
