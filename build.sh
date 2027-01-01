#!/usr/bin/env bash
# Requires Android SDK platform 36, build-tools 36.0.0, Python 3, and JDK 17+.
# New production package preserves the legacy installation. Release signing is pinned to a reviewed public certificate.
set -euo pipefail
cd "$(dirname "$0")"
MODE="${1:---release}"
if [[ $# -gt 1 || ! "$MODE" =~ ^--(release|unsigned|test|bundle)$ ]]; then
  echo "Usage: $0 [--release|--unsigned|--test|--bundle]" >&2; exit 2
fi
VERSION=1.0.5
LEGACY_CERT=9a765a671e601c8a25598fedfbac136e134191ce85b39b4eea8ee8c1847efadb
# This public-only pin must be set after the owner creates and backs up the new key.
CERT_FILE=docs/release-certificate.sha256
EXPECTED_CERT=""
if [[ -f "$CERT_FILE" ]]; then
  EXPECTED_CERT="$(tr -d '[:space:]' < "$CERT_FILE")"
  [[ "$EXPECTED_CERT" =~ ^[0-9a-f]{64}$ && "$EXPECTED_CERT" != "$LEGACY_CERT" ]] || {
    echo "Invalid new release certificate pin." >&2; exit 1;
  }
fi

if [[ "$MODE" == --release ]]; then
  [[ -n "$EXPECTED_CERT" ]] || { echo "New release certificate is not pinned. Refusing to sign." >&2; exit 1; }
  : "${MOODMIX_KEYSTORE:?Set MOODMIX_KEYSTORE to the new permanent release keystore}"
  : "${MOODMIX_KEY_ALIAS:?Set MOODMIX_KEY_ALIAS to the permanent release key alias}"
  : "${MOODMIX_KEY_PASS:?Set MOODMIX_KEY_PASS securely in the environment}"
  [[ -f "$MOODMIX_KEYSTORE" ]] || { echo "Permanent release keystore not found; refusing to create a replacement." >&2; exit 1; }
  KEYSTORE="$MOODMIX_KEYSTORE"
  KEY_ALIAS="$MOODMIX_KEY_ALIAS"
  export MOODMIX_STORE_PASS="${MOODMIX_STORE_PASS:-$MOODMIX_KEY_PASS}"
fi
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK path}"
BT="${ANDROID_BUILD_TOOLS:-$ANDROID_HOME/build-tools/36.0.0}"
JAR="${ANDROID_PLATFORM_JAR:-$ANDROID_HOME/platforms/android-36/android.jar}"
OUT="${OUT_DIR:-$PWD/build}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
# Work in a fresh, disposable directory. A failed build never replaces a release APK.
WORK="$(mktemp -d "$OUT/moodmix-build.XXXXXX")"
trap 'rm -rf -- "$WORK"' EXIT
mkdir -p "$WORK/classes" "$WORK/dex" "$WORK/generated"
[[ -r "$JAR" ]] || { echo "Android API 36 platform missing: $JAR" >&2; exit 1; }
for tool in aapt2 d8 zipalign apksigner; do
  [[ -x "$BT/$tool" ]] || { echo "Android build tool missing: $BT/$tool" >&2; exit 1; }
done
python3 tools/generate_privacy.py --check
MANIFEST=app/src/main/AndroidManifest.xml

if [[ "$MODE" == --test ]]; then
  # Test installs cannot overwrite or access the user's official MoodMix app.
  MANIFEST="$WORK/AndroidManifest.xml"
  sed -e 's/package="com.sanjay.moodmix.app"/package="com.sanjay.moodmix.backuptest"/' \
      -e 's/android:authorities="com.sanjay.moodmix.app.capture"/android:authorities="com.sanjay.moodmix.backuptest.capture"/' \
      -e 's/android:label="MoodMix"/android:label="MoodMix Backup Test"/' \
      app/src/main/AndroidManifest.xml > "$MANIFEST"
  KEYSTORE="${MOODMIX_TEST_KEYSTORE:-$HOME/.android/moodmix-backup-test.jks}"
  [[ ! -e "${MOODMIX_KEYSTORE:-/nonexistent}" || ! "$KEYSTORE" -ef "${MOODMIX_KEYSTORE:-/nonexistent}" ]] || {
    echo "Refusing to use the release keystore for a test build." >&2; exit 1;
  }
  KEY_ALIAS=moodmixtest
  export MOODMIX_KEY_PASS=androidtest
  export MOODMIX_STORE_PASS=androidtest
  if [[ ! -f "$KEYSTORE" ]]; then
    mkdir -p "$(dirname "$KEYSTORE")"
    (umask 077; keytool -genkeypair -keystore "$KEYSTORE" -storepass:env MOODMIX_STORE_PASS \
      -keypass:env MOODMIX_KEY_PASS -alias "$KEY_ALIAS" -keyalg RSA -keysize 2048 \
      -validity 10000 -dname 'CN=MoodMix Isolated Test,O=MoodMix,C=IN' -storetype JKS)
  fi
fi

AAPT2="$BT/aapt2"
PROTO=()
if [[ "$MODE" == --bundle ]]; then
  : "${BUNDLETOOL_JAR:?Set BUNDLETOOL_JAR to the official bundletool JAR}"
  : "${BUNDLE_AAPT2:?Set BUNDLE_AAPT2 to the Google Maven AAPT2 executable}"
  [[ -r "$BUNDLETOOL_JAR" && -x "$BUNDLE_AAPT2" ]] || { echo "Bundle tooling missing." >&2; exit 1; }
  AAPT2="$BUNDLE_AAPT2"
  PROTO=(--proto-format)
fi
"$AAPT2" compile --dir app/src/main/res -o "$WORK/resources.zip"
"$AAPT2" link "${PROTO[@]}" -o "$WORK/resources.apk" -I "$JAR" --manifest "$MANIFEST" \
  --custom-package com.sanjay.moodmix --java "$WORK/generated" -A app/src/main/assets "$WORK/resources.zip"
mapfile -d '' SOURCES < <(find app/src/main/java "$WORK/generated" -name '*.java' -print0)
if [[ -n "${ECJ_JAR:-}" ]]; then
  java -jar "$ECJ_JAR" -8 -bootclasspath "$JAR" -d "$WORK/classes" "${SOURCES[@]}"
else
  javac -source 8 -target 8 -bootclasspath "$JAR" -d "$WORK/classes" "${SOURCES[@]}"
fi
mapfile -d '' CLASSES < <(find "$WORK/classes" -name '*.class' -print0)
"$BT/d8" --lib "$JAR" --min-api 23 --output "$WORK/dex" "${CLASSES[@]}"
if [[ "$MODE" == --bundle ]]; then
  python3 tools/pack_bundle_module.py "$WORK/resources.apk" "$WORK/dex" "$WORK/base.zip"
  java -jar "$BUNDLETOOL_JAR" build-bundle --modules="$WORK/base.zip" --output="$WORK/app.aab"
  java -jar "$BUNDLETOOL_JAR" validate --bundle="$WORK/app.aab"
  mv -f "$WORK/app.aab" "$OUT/MoodMix-$VERSION-Play-unsigned.aab"
  echo "Verified unsigned App Bundle. Sign with your authorized Play upload key before submission."
  exit 0
fi
cp "$WORK/resources.apk" "$WORK/unsigned.apk"
(cd "$WORK/dex" && zip -q "$WORK/unsigned.apk" ./*.dex)
"$BT/zipalign" -f 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"
"$BT/zipalign" -c 4 "$WORK/aligned.apk"

if [[ "$MODE" == --unsigned ]]; then
  mv -f "$WORK/aligned.apk" "$OUT/MoodMix-$VERSION-unsigned.apk"
  echo "Unsigned build only; not installable. No signing key was used."
  exit 0
fi

"$BT/apksigner" sign --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" \
  --ks-pass env:MOODMIX_STORE_PASS --key-pass env:MOODMIX_KEY_PASS \
  --out "$WORK/signed.apk" "$WORK/aligned.apk"
VERIFY="$("$BT/apksigner" verify --verbose --print-certs "$WORK/signed.apk")"
printf '%s\n' "$VERIFY"
CERT="$(printf '%s\n' "$VERIFY" | awk -F ': ' '/^Signer #1 certificate SHA-256 digest: / {print tolower($2)}')"
[[ "$CERT" =~ ^[0-9a-f]{64}$ ]] || { echo "Unable to validate signing certificate." >&2; exit 1; }
if [[ "$MODE" == --release ]]; then
  [[ "$CERT" == "$EXPECTED_CERT" ]] || {
    echo "Release certificate mismatch; refusing to produce an incompatible upgrade." >&2; exit 1;
  }
  DEST="$OUT/MoodMix-$VERSION.apk"
else
  [[ "$CERT" != "$EXPECTED_CERT" && "$CERT" != "$LEGACY_CERT" ]] || { echo "Test build must not use the release certificate." >&2; exit 1; }
  DEST="$OUT/MoodMix-$VERSION-test.apk"
fi
mv -f "$WORK/signed.apk" "$DEST"
echo "Verified: $DEST"
