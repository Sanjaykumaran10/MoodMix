#!/usr/bin/env bash
# Requires Android SDK platform 35, build-tools 35.0.0, and JDK 17+.
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK path}"
BT="${ANDROID_BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}"
JAR="${ANDROID_PLATFORM_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}"
OUT="${OUT_DIR:-$PWD/build}"
KEYSTORE="${MOODMIX_KEYSTORE:-$HOME/.android/moodmix-beta.jks}"
KEY_ALIAS="${MOODMIX_KEY_ALIAS:-moodmixbeta}"
export MOODMIX_KEY_PASS="${MOODMIX_KEY_PASS:-android}"
rm -rf "$OUT/classes" "$OUT/dex" "$OUT/generated"
mkdir -p "$OUT/classes" "$OUT/dex" "$OUT/generated" "$(dirname "$KEYSTORE")"
"$BT/aapt2" compile --dir app/src/main/res -o "$OUT/resources.zip"
"$BT/aapt2" link -o "$OUT/resources.apk" -I "$JAR" --manifest app/src/main/AndroidManifest.xml --java "$OUT/generated" -A app/src/main/assets "$OUT/resources.zip"
if [[ -n "${ECJ_JAR:-}" ]]; then
 java -jar "$ECJ_JAR" -8 -bootclasspath "$JAR" -d "$OUT/classes" $(find app/src/main/java "$OUT/generated" -name '*.java')
else
 javac -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/classes" $(find app/src/main/java "$OUT/generated" -name '*.java')
fi
"$BT/d8" --lib "$JAR" --min-api 23 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
cp "$OUT/resources.apk" "$OUT/unsigned.apk"
(cd "$OUT/dex" && zip -q "$OUT/unsigned.apk" classes.dex)
"$BT/zipalign" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
if [ ! -f "$KEYSTORE" ]; then
 keytool -genkeypair -keystore "$KEYSTORE" -storepass:env MOODMIX_KEY_PASS -keypass:env MOODMIX_KEY_PASS -alias "$KEY_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=MoodMix Beta,O=MoodMix,C=IN' -storetype JKS
fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" --ks-pass env:MOODMIX_KEY_PASS --key-pass env:MOODMIX_KEY_PASS --out "$OUT/MoodMix-0.4.0-beta.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose --print-certs "$OUT/MoodMix-0.4.0-beta.apk"
