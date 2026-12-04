#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -d /opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home ]]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
fi
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
cd apps/mobile
npx expo prebuild --platform android --no-install
cd android
# Bundle JS into a standalone sideloadable development APK; no Metro connection needed.
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon
cd ../../..
mkdir -p artifacts
cp apps/mobile/android/app/build/outputs/apk/release/app-release.apk artifacts/phone-agent.apk
printf 'APK: %s/artifacts/phone-agent.apk\n' "$PWD"
