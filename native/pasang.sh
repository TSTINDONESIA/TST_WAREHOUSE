#!/bin/sh
# dijalankan setelah `npx cap add android`
set -e
D=android/app/src/main
J=$D/java/id/tst/eventcontrol
cp native/AbsenPlugin.java $J/
cat > $J/MainActivity.java <<'J'
package id.tst.eventcontrol;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle b) {
    registerPlugin(AbsenPlugin.class);
    super.onCreate(b);
  }
}
J
sed -i 's#</manifest>#    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n</manifest>#' $D/AndroidManifest.xml
printf '\ndependencies { implementation "com.google.android.gms:play-services-location:21.3.0" }\n' >> android/app/build.gradle
cp google-services.json android/app/
# ikon aplikasi dari logo TST
R=$D/res
mkdir -p $R/drawable-nodpi
cp public/icon-512.png $R/drawable-nodpi/logo_tst.png
for d in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  cp public/icon-512.png $R/mipmap-$d/ic_launcher.png
  cp public/icon-512.png $R/mipmap-$d/ic_launcher_round.png
done
for n in ic_launcher ic_launcher_round; do
cat > $R/mipmap-anydpi-v26/$n.xml <<'X'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground><inset android:drawable="@drawable/logo_tst" android:inset="16%"/></foreground>
</adaptive-icon>
X
done
sed -i 's/#FFFFFF/#061A45/I' $R/values/ic_launcher_background.xml
