# Panduan Absensi

## Pasang
1. Paket Spark cukup: publish `database.rules.json` di Console, lalu deploy web. Folder `functions/` tidak dipakai absensi dan akun (jangan di-deploy; rules absensi mengandalkan `src/absen.js`).
2. GitHub > Actions > Build APK > Run workflow. Unduh artifact `tst-apk`.

## Keystore release (sekali saja; simpan cadangannya, jangan di repo)
    keytool -genkeypair -v -keystore tst.jks -alias tst -keyalg RSA -keysize 2048 -validity 10000
    base64 -w0 tst.jks
Isi secret GitHub: `KEYSTORE_B64`, `KEYSTORE_PASSWORD` (password store dan key harus sama), `KEY_ALIAS`.

## Admin
1. Kelola Absensi > Tambah kantor (koordinat bisa disalin dari OpenStreetMap).
2. Tetapkan lokasi kerja tiap karyawan.
3. Isi hari libur, tekan QR, tampilkan di layar kantor.
4. Setujui izin, unduh rekap Excel/PDF (disarankan lewat browser komputer).
5. Karyawan ganti HP: tekan Reset HP.

## Karyawan
1. Pasang APK, login, buka Absensi.
2. Tekan Scan masuk / Scan pulang, arahkan ke QR kantor, izinkan lokasi presisi.
3. Izin, sakit, cuti diajukan di halaman yang sama.

## Keterbatasan
- Deteksi lokasi palsu, root, dan emulator bersifat dasar dan dapat diakali.
- Foto QR masih bisa dikirim ke orang lain selama masa berlakunya.
- Alpa hanya Senin-Jumat (bukan hari libur), dihitung sejak absen pertama.
- Belum ada Play Integrity.

## Aturan jam kerja dan upah (src/upah.js)
- Tidak ada jam masuk/pulang tetap dan tidak ada status terlambat.
- Senin-Sabtu: lembur setelah 12 jam, Rp15.000 per jam, dibulatkan ke atas.
- Sabtu on call: tidak wajib absen.
- Minggu dan tanggal merah: Rp200.000 sejak absen masuk, tanpa tambahan lembur.
- Libur nasional dan cuti bersama 2027 sudah bawaan (src/libur2027.js, SKB 15 September 2026). Tanggal lain diisi admin di menu Hari libur.
- Lupa absen pulang: lembur tidak terhitung. Pulang lewat tengah malam dicatat ke tanggal masuk (maksimal 24 jam).
