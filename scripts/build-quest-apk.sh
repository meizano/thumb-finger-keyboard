#!/usr/bin/env bash
set -euo pipefail

# Build a signed release APK for Meta Quest 2 / Quest 3 / Quest 3S sideloading.
# Prerequisites: Node.js 20+, Java JDK 17+, Android SDK (ANDROID_HOME), and Gradle 8.7+.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
QUEST_DIR="$ROOT_DIR/android-quest"
ASSETS_DIR="$QUEST_DIR/app/src/main/assets"
RELEASE_DIR="$ROOT_DIR/release"
KEYSTORE="${PHALANX_KEYSTORE_FILE:-$QUEST_DIR/release.keystore}"
KEY_PASS="${PHALANX_KEYSTORE_PASSWORD:-phalanxxr2026}"
KEY_ALIAS="${PHALANX_KEY_ALIAS:-phalanxxr}"

echo "[1/4] Building PhalanxXR production web bundle..."
cd "$ROOT_DIR"
npm ci --legacy-peer-deps --no-audit --no-fund || npm install --legacy-peer-deps --no-audit --no-fund
npm run build

echo "[2/4] Bundling dist/ into Meta Quest Android assets..."
rm -rf "$ASSETS_DIR"
mkdir -p "$ASSETS_DIR"
cp -R "$ROOT_DIR/dist/." "$ASSETS_DIR/"

if [ ! -f "$KEYSTORE" ]; then
  echo "[3/4] Generating local release signing keystore at $KEYSTORE..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KEY_PASS" -keypass "$KEY_PASS" \
    -dname "CN=PhalanxXR, OU=SpatialHCI, O=PhalanxXR, L=Local, S=NA, C=US"
else
  echo "[3/4] Using existing release keystore at $KEYSTORE..."
fi

echo "[4/4] Compiling signed release APK for Meta Quest 2 & 3..."
cd "$QUEST_DIR"
export PHALANX_KEYSTORE_FILE="$KEYSTORE"
export PHALANX_KEYSTORE_PASSWORD="$KEY_PASS"
export PHALANX_KEY_ALIAS="$KEY_ALIAS"
export PHALANX_KEY_PASSWORD="$KEY_PASS"

if [ -x "./gradlew" ]; then
  ./gradlew assembleRelease --no-daemon
else
  gradle assembleRelease --no-daemon
fi

mkdir -p "$RELEASE_DIR"
APK_OUT="$RELEASE_DIR/PhalanxXR-quest-release.apk"
cp "$QUEST_DIR/app/build/outputs/apk/release/app-release.apk" "$APK_OUT"

echo ""
echo "Done! Signed release APK ready at: $APK_OUT"
echo "Sideload onto Meta Quest 2 / 3 via ADB:"
echo "  adb install -r \"$APK_OUT\""
echo "Or drag and drop $APK_OUT into SideQuest."
