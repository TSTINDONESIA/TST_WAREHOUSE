import { useState } from 'react';
import writeXlsxFile from 'write-excel-file';
import { useVal, list, today, fmtDate } from '../util.js';
import { createPdf, bagikanPdf } from '../pdf.js';
import { LIBUR_2027 } from '../libur2027.js';
import { upah, hariKe, rupiah } from '../upah.js';
import { jam } from './Absensi.jsx';

const KOLOM = ['Nama', 'Hadir', 'Izin', 'Sakit', 'Cuti', 'Alpa', 'Hari libur', 'Jam lembur', 'Upah lembur', 'Upah libur', 'Total'];
const UANG = 8; // kolom mulai dari sini berisi rupiah

export function hitung(users, catatan, izin, libur, bulan, hariIni) {
  const [y, m] = bulan.split('-').map(Number);
  const hari = Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${bulan}-${String(i + 1).padStart(2, '0')}`);
  const rinci = [];
  const rows = list(users).filter((u) => u.aktif).map((u) => {
    const n = { hadir: 0, izin: 0, sakit: 0, cuti: 0, alpa: 0, minggu: 0, jam: 0, lembur: 0, upahMinggu: 0 };
    const pertama = Object.keys(catatan?.[u.id] || {}).sort()[0];
    hari.forEach((t) => {
      const a = catatan?.[u.id]?.[t];
      if (a) {
        const p = upah(a, t, libur);
        n.hadir++; n.jam += p.jam; n.lembur += p.lembur; n.upahMinggu += p.minggu; if (p.minggu) n.minggu++;
        rinci.push([u.nama, t, jam(a.masuk?.waktu), jam(a.pulang?.waktu), p.jam, p.lembur + p.minggu]);
        return;
      }
      if ([0, 6].includes(hariKe(t)) || libur?.[t]) return; // Sabtu on call, Minggu libur
      const d = Object.values(izin?.[u.id] || {}).find((x) => x.status === 'disetujui' && x.mulai <= t && t <= x.selesai);
      if (d) n[d.jenis]++;
      else if (t < hariIni && pertama && t >= pertama) n.alpa++;
    });
    return [u.nama, n.hadir, n.izin, n.sakit, n.cuti, n.alpa, n.minggu, n.jam, n.lembur, n.upahMinggu, n.lembur + n.upahMinggu];
  });
  const total = ['TOTAL', ...KOLOM.slice(1).map((_, i) => rows.reduce((s, r) => s + r[i + 1], 0))];
  return { rows: [...rows, total], rinci };
}

const tampil = (v, i) => (i >= UANG ? rupiah(v) : v);

export function Rekap({ users, catatan, izin }) {
  const libur = { ...LIBUR_2027, ...useVal('absensi/libur') };
  const [bulan, setBulan] = useState(today().slice(0, 7));
  const [buka, setBuka] = useState(false);
  const { rows, rinci } = hitung(users, catatan, izin, libur, bulan, today());
  const KEPALA_RINCI = ['Nama', 'Tanggal', 'Masuk', 'Pulang', 'Jam lembur', 'Upah (Rp)'];

  function excel() {
    const sel = (v) => ({ value: v, type: typeof v === 'number' ? Number : String });
    const tebal = (a) => a.map((value) => ({ value, fontWeight: 'bold' }));
    writeXlsxFile([tebal(KOLOM), ...rows.map((r) => r.map(sel)), [], tebal(KEPALA_RINCI), ...rinci.map((r) => r.map(sel))], { fileName: `rekap-${bulan}.xlsx` });
  }
  function pdf() {
    const d = createPdf();
    d.title('PT. TST INDONESIA');
    d.title('Rekap Absensi ' + bulan, 11);
    const w = [85, 32, 28, 30, 28, 28, 38, 32, 68, 68, 68];
    d.table(KOLOM.map((h, i) => ({ h: h === 'Jam lembur' ? 'Jam' : h, w: w[i], right: i > 0 })), rows.map((r) => r.map((v, i) => (i >= UANG ? v.toLocaleString('id-ID') : String(v)))));
    bagikanPdf(d.toBlob(), `rekap-${bulan}.pdf`, 'Rekap Absensi');
  }
  if (!buka) return <div className="card"><button onClick={() => setBuka(true)}>Rekap semua absensi karyawan</button></div>;
  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      <h3>Rekap semua absensi</h3>
      <div className="row"><input type="month" aria-label="Bulan" value={bulan} onChange={(e) => e.target.value && setBulan(e.target.value)} /><button onClick={excel}>Excel</button><button onClick={pdf}>PDF</button><button className="ghost" onClick={() => setBuka(false)}>Tutup</button></div>
      <table><thead><tr>{KOLOM.map((k) => <th key={k}>{k}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{tampil(v, j)}</td>)}</tr>)}</tbody></table>
      <h3>Rincian harian</h3>
      <table><thead><tr>{KEPALA_RINCI.map((k) => <th key={k}>{k}</th>)}</tr></thead>
        <tbody>{rinci.map((r, i) => <tr key={i}><td>{r[0]}</td><td>{fmtDate(r[1])}</td><td>{r[2]}</td><td>{r[3]}</td><td>{r[4]}</td><td>{rupiah(r[5])}</td></tr>)}</tbody></table>
    </div>
  );
}
