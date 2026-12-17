package id.tst.eventcontrol;

import android.Manifest;
import android.annotation.SuppressLint;
import android.location.Location;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import java.io.File;

@CapacitorPlugin(name = "Absen", permissions = { @Permission(alias = "lokasi", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }) })
public class AbsenPlugin extends Plugin {
  @PluginMethod
  public void lokasi(PluginCall call) {
    if (getPermissionState("lokasi") != PermissionState.GRANTED) requestPermissionForAlias("lokasi", call, "izin");
    else ambil(call);
  }

  @PermissionCallback
  private void izin(PluginCall call) {
    if (getPermissionState("lokasi") == PermissionState.GRANTED) ambil(call);
    else call.reject("Izin lokasi presisi ditolak.");
  }

  @SuppressLint("MissingPermission")
  private void ambil(PluginCall call) {
    LocationServices.getFusedLocationProviderClient(getContext())
      .getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, null)
      .addOnSuccessListener(l -> {
        if (l == null) { call.reject("GPS tidak tersedia."); return; }
        JSObject o = new JSObject();
        o.put("lat", l.getLatitude());
        o.put("lng", l.getLongitude());
        o.put("akurasi", l.getAccuracy());
        o.put("waktu", l.getTime());
        o.put("mock", Build.VERSION.SDK_INT >= 31 ? l.isMock() : l.isFromMockProvider());
        o.put("root", new File("/system/bin/su").exists() || new File("/system/xbin/su").exists() || new File("/sbin/su").exists());
        o.put("emulator", Build.FINGERPRINT.contains("generic") || Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish"));
        o.put("perangkat", Settings.Secure.getString(getContext().getContentResolver(), Settings.Secure.ANDROID_ID));
        call.resolve(o);
      })
      .addOnFailureListener(e -> call.reject("Gagal membaca GPS."));
  }
}
