// Aturan upah TST: Senin-Sabtu lembur setelah 12 jam kerja (dibulatkan ke atas), Minggu dan tanggal merah bayaran tetap.
export const TARIF_LEMBUR = 15000;
export const UPAH_MINGGU = 200000;
export const BATAS_MENIT = 12 * 60;

export const hariKe = (tanggal) => new Date(tanggal + 'T00:00:00Z').getUTCDay(); // 0 = Minggu
export const rupiah = (n) => 'Rp' + n.toLocaleString('id-ID');

export function upah(a, tanggal, libur) {
  if (!a?.masuk) return { jam: 0, lembur: 0, minggu: 0 };
  if (hariKe(tanggal) === 0 || libur?.[tanggal]) return { jam: 0, lembur: 0, minggu: UPAH_MINGGU };
  // dihitung per menit penuh, supaya kelebihan beberapa detik tidak jadi 1 jam
  const menit = a.pulang ? Math.floor((a.pulang.waktu - a.masuk.waktu) / 60000) : 0;
  const jam = Math.ceil(Math.max(0, menit - BATAS_MENIT) / 60);
  return { jam, lembur: jam * TARIF_LEMBUR, minggu: 0 };
}
