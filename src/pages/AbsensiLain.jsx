import { useState } from 'react';
import { ref, push, set, update, remove } from 'firebase/database';
import { db } from '../firebase.js';
import { useVal, list, fmtDate, audit } from '../util.js';
import { useAuth } from '../AuthContext.jsx';

export function Izin() {
  const { profile } = useAuth();
  const data = list(useVal('absensi/izin/' + profile.uid)).reverse();
  const [f, setF] = useState({ jenis: 'izin', mulai: '', selesai: '', alasan: '' });
  const [msg, setMsg] = useState('');
  const isi = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  async function kirim(e) {
    e.preventDefault();
    if (f.selesai < f.mulai) return setMsg('Tanggal selesai sebelum tanggal mulai.');
    try {
      await set(push(ref(db, 'absensi/izin/' + profile.uid)), { ...f, nama: profile.nama, status: 'menunggu' });
      setF({ ...f, alasan: '' }); setMsg('Pengajuan terkirim.');
    } catch (x) { setMsg('Gagal: ' + x.message); }
  }
  return (
    <form className="card" onSubmit={kirim}>
      <h3>Pengajuan izin, sakit, cuti</h3>
      <label>Jenis<select {...isi('jenis')}><option value="izin">Izin</option><option value="sakit">Sakit</option><option value="cuti">Cuti</option></select></label>
      <label>Mulai<input type="date" required {...isi('mulai')} /></label>
      <label>Selesai<input type="date" required {...isi('selesai')} /></label>
      <label>Alasan<input required maxLength={300} {...isi('alasan')} /></label>
      <button>Ajukan</button>{msg && <p role="status">{msg}</p>}
      {data.map((d) => <p key={d.id}>{d.jenis}, {fmtDate(d.mulai)} – {fmtDate(d.selesai)}: <b>{d.status}</b> {d.catatan}</p>)}
    </form>
  );
}

export function KelolaLain({ izin, kantor, users }) {
  const { profile } = useAuth();
  const libur = useVal('absensi/libur');
  const [l, setL] = useState({ tgl: '', nama: '' });
  const [msg, setMsg] = useState('');
  const coba = (p) => p.then(() => setMsg('')).catch((e) => setMsg('Gagal: ' + e.message));
  const semua = Object.entries(izin || {}).flatMap(([uid, o]) => list(o).map((d) => ({ ...d, uid }))).filter((d) => d.status === 'menunggu');
  function putus(d, status) {
    const catatan = window.prompt('Keterangan (opsional)') || '';
    coba(update(ref(db, `absensi/izin/${d.uid}/${d.id}`), { status, catatan }).then(() => {
      audit(profile.uid, 'izin_' + status, d.nama).catch(() => {});
      push(ref(db, 'notifications/' + d.uid), { judul: 'Pengajuan ' + status, pesan: `${d.jenis} ${fmtDate(d.mulai)} ${catatan}`, waktu: Date.now(), dari: profile.uid }).catch(() => {});
    }));
  }
  return (
    <>
      {msg && <p className="err">{msg}</p>}
      <div className="card"><h3>Pengajuan menunggu</h3>
        {semua.map((d) => <p key={d.id}>{d.nama}: {d.jenis}, {fmtDate(d.mulai)} – {fmtDate(d.selesai)}. {d.alasan} <button onClick={() => putus(d, 'disetujui')}>Setujui</button> <button className="ghost" onClick={() => putus(d, 'ditolak')}>Tolak</button></p>)}
      </div>
      <div className="card"><h3>Lokasi kerja dan perangkat karyawan</h3>
        {list(users).filter((u) => u.aktif).map((u) => (
          <p key={u.id}>{u.nama} <select aria-label={'Kantor ' + u.nama} value={u.kantorId || ''} onChange={(e) => coba(set(ref(db, `users/${u.id}/kantorId`), e.target.value || null))}><option value="">Semua kantor</option>{kantor.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}</select> <button className="ghost" onClick={() => coba(remove(ref(db, 'absensi/perangkat/' + u.id)))}>Reset HP</button></p>
        ))}
      </div>
      <form className="card" onSubmit={(e) => { e.preventDefault(); coba(set(ref(db, 'absensi/libur/' + l.tgl), l.nama)); }}>
        <h3>Hari libur</h3>
        <p>Libur nasional dan cuti bersama 2027 sudah otomatis. Tambahkan di sini hanya tanggal lain.</p>
        <input type="date" required aria-label="Tanggal libur" value={l.tgl} onChange={(e) => setL({ ...l, tgl: e.target.value })} />
        <input required placeholder="Nama libur" value={l.nama} onChange={(e) => setL({ ...l, nama: e.target.value })} /><button>Tambah</button>
        {Object.entries(libur || {}).map(([t, n]) => <p key={t}>{fmtDate(t)}: {n} <button type="button" className="ghost" onClick={() => coba(remove(ref(db, 'absensi/libur/' + t)))}>Hapus</button></p>)}
      </form>
    </>
  );
}
