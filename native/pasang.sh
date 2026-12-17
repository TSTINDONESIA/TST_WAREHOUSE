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
