import { useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { httpsCallable } from 'firebase/functions';
import { auth, fn } from '../firebase.js';
import { useAuth } from '../AuthContext.jsx';
import { useVal, list, fmt, fmtDate } from '../util.js';
import { bunyi, unlockBeep } from '../sound.js';
import QrCamera from '../QrCamera.jsx';
import { LIBUR_2027 } from '../libur2027.js';
import { upah, rupiah } from '../upah.js';
import { Izin } from './AbsensiLain.jsx';

const Native = registerPlugin('Absen');

export const jam = (t) => (t ? new Date(t).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-');

// kumpulkan 3 sampel GPS berjarak ±1 detik
async function ambilLokasi() {
  const hasil = [];
  for (let i = 0; i < 3; i++) {
    if (Capacitor.getPlatform() === 'android') {
      const p = await Native.lokasi();
      hasil.push(p);
      await new Promise((r) => setTimeout(r, 1000));
      continue;
    }
    const p = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }));
    hasil.push({ lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy, waktu: p.timestamp });
    await new Promise((r) => setTimeout(r, 1000));
  }
  return hasil;
}

export default function Absensi() {
  const { profile } = useAuth();
  const riwayat = list(useVal('absensi/catatan/' + profile.uid)).sort((a, b) => b.id.localeCompare(a.id)).slice(0, 31);
  const libur = { ...LIBUR_2027, ...useVal('absensi/libur') };
  const [jenis, setJenis] = useState(null);
  const [msg, setMsg] = useState(null);
  const sibuk = useRef(false);

  async function kirim(token) {
    if (sibuk.current) return;
    sibuk.current = true;
    const j = jenis;
    setJenis(null); bunyi.scan(); setMsg({ text: 'Memeriksa lokasi…' });
    try {
      const sampel = await ambilLokasi();
      const { data: d } = await httpsCallable(fn, 'absen')({ token, sampel, jenis: j, hp: sampel.find((s) => s.mock) || sampel[sampel.length - 1] });
      setMsg({ text: `Check-${j === 'masuk' ? 'in' : 'out'} berhasil: ${d.nama}, ${fmt(d.waktu)}, ${d.kantor}. Jarak ${d.jarak} m, akurasi ${d.akurasi} m. ID ${d.id}` });
    } catch (e) {
      bunyi.gagal();
      setMsg({ err: true, text: e.code === 1 ? 'Izin lokasi ditolak. Aktifkan di pengaturan HP.' : typeof e.code === 'number' ? 'GPS tidak tersedia. Aktifkan lokasi lalu coba lagi.' : e.message });
    } finally { sibuk.current = false; }
  }
  return (
    <div onPointerDown={unlockBeep}>
      <div className="card"><b>{profile.nama}</b><br />{auth.currentUser?.email}</div>
      <div className="card row">
        <button onClick={() => { setMsg(null); setJenis('masuk'); }}>Scan masuk</button>
        <button className="dark" onClick={() => { setMsg(null); setJenis('pulang'); }}>Scan pulang</button>
        {jenis && <button className="ghost" onClick={() => setJenis(null)}>Batal</button>}
      </div>
      {jenis && <QrCamera onCode={kirim} hint="Arahkan kamera ke QR absensi di layar kantor." />}
      {msg && <p className={msg.err ? 'err' : 'card'} role="status">{msg.text}</p>}
      <div className="card" style={{ overflowX: 'auto' }}>
        <table><thead><tr><th>Tanggal</th><th>Masuk</th><th>Pulang</th><th>Jam lembur</th><th>Upah tambahan</th></tr></thead>
          <tbody>{riwayat.map((r) => <tr key={r.id}><td>{fmtDate(r.id)}</td><td>{jam(r.masuk?.waktu)}</td><td>{jam(r.pulang?.waktu)}</td><td>{upah(r, r.id, libur).jam}</td><td>{rupiah(upah(r, r.id, libur).lembur + upah(r, r.id, libur).minggu)}</td></tr>)}</tbody></table>
      </div>
      <Izin />
    </div>
  );
}
