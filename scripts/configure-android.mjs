import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, 'utf8');
  const perms = [
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />',
    '<uses-permission android:name="android.permission.USE_EXACT_ALARM" />',
    '<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />',
    '<uses-permission android:name="android.permission.VIBRATE" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />'
  ];
  for (const p of perms) {
    const permName = p.match(/android:name="([^"]+)"/)[1];
    if (!xml.includes(permName)) {
      xml = xml.replace('<application', p + '\n    <application');
    }
  }
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Patched AndroidManifest.xml with Android 17 permissions.');
}

// Create monochrome status-bar vector icon for Android 17 / One UI 9.0
const drawableDir = path.resolve('android/app/src/main/res/drawable');
fs.mkdirSync(drawableDir, { recursive: true });
const iconXml = [
  '<?xml version="1.0" encoding="utf-8"?>',
  '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">',
  '  <path android:fillColor="#FFFFFF" android:pathData="M9,16.17L4.83,12l-1.42,1.41L9,19 21,7l-1.41,-1.41z"/>',
  '</vector>'
].join('\n');
fs.writeFileSync(path.join(drawableDir, 'ic_stat_flowlist.xml'), iconXml, 'utf8');

// Configure persistent release signing in android/app/build.gradle
const gradlePath = path.resolve('android/app/build.gradle');
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  if (!gradle.includes('flowlistRelease')) {
    const signingBlock = `
    signingConfigs {
        flowlistRelease {
            storeFile file('../../flowlist-signing.keystore')
            storePassword 'flowlist2026'
            keyAlias 'flowlist'
            keyPassword 'flowlist2026'
        }
    }`;
    gradle = gradle.replace('buildTypes {', signingBlock + '\n    buildTypes {');
    gradle = gradle.replace(/buildTypes\s*\{\s*release\s*\{/, 'buildTypes {\n        release {\n            signingConfig signingConfigs.flowlistRelease');
    fs.writeFileSync(gradlePath, gradle, 'utf8');
    console.log('Configured persistent release APK signing in build.gradle.');
  }
}