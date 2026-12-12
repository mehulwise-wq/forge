#!/usr/bin/env bash
# Builds an unsigned APK with the plain Android SDK tools. No Gradle, no libraries.
set -euo pipefail
cd "$(dirname "$0")"
TOOLS=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
JAR="$ANDROID_HOME/platforms/android-34/android.jar"
rm -rf out && mkdir -p out/assets out/classes out/dex
cp -r ../index.html ../app.css ../app.js ../sleep.js ../pose-rules.js ../icon-f-192.png ../fonts ../vendor out/assets/
"$TOOLS/aapt2" compile --dir res -o out/res.zip
"$TOOLS/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -A out/assets -o out/base.apk out/res.zip
javac -nowarn --release 11 -classpath "$JAR" -d out/classes java/com/forge/home/*.java
"$TOOLS/d8" --min-api 26 --lib "$JAR" --output out/dex $(find out/classes -name '*.class')
(cd out/dex && zip -q ../base.apk classes.dex)
"$TOOLS/zipalign" -f -p 4 out/base.apk out/forge-unsigned.apk
