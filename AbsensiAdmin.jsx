import { useEffect, useState } from 'react';
import { ref, push, set } from 'firebase/database';
import { db } from '../firebase.js';
import { buatQr } from '../absen.js';
import { useVal, list, today, fmt, audit } from '../util.js';
import { useAuth } from '../AuthContext.jsx';
import { QR } from '../components.jsx';
import { KelolaLain } from './AbsensiLain.jsx';
import { Rekap } from './AbsensiRekap.jsx';
import { jam } from './Absensi.jsx';

const KOSONG = { nama: '', alamat: '', lat: '', lng: '', radius: 50, akurasiMaks: 30, ttl: 30, wajibApk: true, aktif: true };
const LABEL = { nama: 'Nama kantor', alamat: 'Alamat', lat: 'Latitude', lng: 'Longitude', radius: 'Radius (m)', akurasiMaks: 'Akurasi maks (m)', ttl: 'Umur QR (detik)' };
const ANGKA = ['lat', 'lng', 'radius', 'akurasiMaks', 'ttl'];

function QrLayar({ kantorId, ttl }) {
  const [token, setToken] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    let t, mati = false, lama;
    setToken('');
    const muat = async () => {
      let tunggu = 5;
      try {
        lama = await buatQr(kantorId, lama);
        if (mati) return;
        setToken(lama.teks); setErr(''); tunggu = Math.max(5, ttl - 5);
      } catch (e) { if (mati) return; setToken(''); setErr(e.message); }
      t = setTimeout(muat, tunggu * 1000);
    };
    muat();
    return () => { mati = true; clearTimeout(t); };
  }, [kantorId, ttl]);
  return <div className="card">{token ? <QR text={token} size={300} /> : <p>{err || 'Membuat QR…'}</p>}</div>;
}

export default function AbsensiAdmin() {
  const { profile } = useAuth();
  const kantor = list(useVal('absensi/kantor'));
  const catatan = useVal('absensi/catatan');
  const tolak = list(useVal('absensi/log')).sort((a, b) => b.waktu - a.waktu).slice(0, 20);
  const users = useVal('users');
  const izin = useVal('absensi/izin');
  const [tgl, setTgl] = useState(today());
  const [form, setForm] = useState(null);
  const [tampil, setTampil] = useState('');
  const [msg, setMsg] = useState('');
  const hadir = list(users).filter((u) => u.aktif).map((u) => ({ ...u, a: catatan?.[u.id]?.[tgl], izin: Object.values(izin?.[u.id] || {}).find((d) => d.status === 'disetujui' && d.mulai <= tgl && tgl <= d.selesai)?.jenis }));

  async function simpan(e) {
    e.preventDefault();
    const { id, ...d } = form;
    ANGKA.forEach((k) => { d[k] = Number(d[k]); });
    try {
      const key = id || push(ref(db, 'absensi/kantor')).key;
      await set(ref(db, 'absensi/kantor/' + key), d);
      audit(profile.uid, 'simpan_kantor', d.nama).catch(() => {});
      setForm(null); setMsg('');
    } catch (x) { setMsg('Gagal menyimpan: ' + x.message); }
  }
  function csv() {
    const sel = (v) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['Nama', 'Tanggal', 'Masuk', 'Pulang', 'Keterangan', 'Kantor', 'Jarak masuk (m)'], ...hadir.map((u) => [u.nama, tgl, jam(u.a?.masuk?.waktu), jam(u.a?.pulang?.waktu), u.a ? 'Hadir' : u.izin || 'Belum hadir', u.a?.masuk?.kantor, u.a?.masuk?.jarak])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(sel).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `absensi-${tgl}.csv`; a.click();
  }
  return (
    <div>
      <div className="card row">
        {kantor.map((k) => <span key={k.id}><button className="ghost" onClick={() => setForm({ ...KOSONG, ...k })}>Ubah {k.nama}</button>{k.aktif && <button onClick={() => setTampil(k.id)}>QR</button>}</span>)}
        <button className="dark" onClick={() => setForm({ ...KOSONG })}>Tambah kantor</button>
      </div>
      {tampil && <QrLayar key={tampil} kantorId={tampil} ttl={kantor.find((k) => k.id === tampil)?.ttl || 30} />}
      {form && (
        <form className="card" onSubmit={simpan}>
          {Object.entries(LABEL).map(([k, l]) => <label key={k}>{l}<input required={k !== 'alamat'} type={ANGKA.includes(k) ? 'number' : 'text'} step="any" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>)}
          <label><input type="checkbox" checked={form.aktif} onChange={(e) => setForm({ ...form, aktif: e.target.checked })} /> Aktif</label>
          <label><input type="checkbox" checked={!!form.wajibApk} onChange={(e) => setForm({ ...form, wajibApk: e.target.checked })} /> Wajib APK Android</label>
          <button>Simpan</button> <button type="button" className="ghost" onClick={() => setForm(null)}>Batal</button>
          {msg && <p className="err">{msg}</p>}
        </form>
      )}
      <div className="card" style={{ overflowX: 'auto' }}>
        <div className="row"><input type="date" aria-label="Tanggal" value={tgl} onChange={(e) => setTgl(e.target.value)} /><button onClick={csv}>Unduh CSV</button><span>Hadir {hadir.filter((u) => u.a).length}/{hadir.length}</span></div>
        <table><thead><tr><th>Nama</th><th>Masuk</th><th>Pulang</th><th>Jarak</th><th>Status</th></tr></thead>
          <tbody>{hadir.map((u) => <tr key={u.id}><td>{u.nama}</td><td>{jam(u.a?.masuk?.waktu)}</td><td>{jam(u.a?.pulang?.waktu)}</td><td>{u.a?.masuk ? u.a.masuk.jarak + ' m' : '-'}</td><td>{u.a ? 'Hadir' : u.izin || 'Belum hadir'}</td></tr>)}</tbody></table>
      </div>
      <Rekap users={users} catatan={catatan} izin={izin} />
      <KelolaLain izin={izin} kantor={kantor} users={users} />
      <div className="card"><h3>Percobaan ditolak</h3>{tolak.map((x) => <p key={x.id}>{fmt(x.waktu)}: {x.nama}, {x.alasan}</p>)}</div>
    </div>
  );
}
