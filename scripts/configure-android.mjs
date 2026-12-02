// Patches the generated Capacitor Android project (android/) for FlowList.
// Runs after `npx cap add android`. Every patch is verified: if Capacitor's template
// changes and a patch no longer applies, this script throws and the build stops,
// instead of silently producing an unsigned or misconfigured APK.
//
// Signing reads ONLY environment variables (never hardcode passwords here):
//   FLOWLIST_KEYSTORE_PATH  path to the decoded keystore (set by the workflow)
//   KEYSTORE_PASSWORD       keystore password, also used as the key password
//   KEY_ALIAS               key alias
// Versioning: FLOWLIST_VERSION_CODE (integer) and FLOWLIST_VERSION_NAME.
import fs from 'node:fs';
import path from 'node:path';

const MARKER = '// flowlist:configured';

function fail(msg) {
  throw new Error(`configure-android: ${msg}`);
}

function read(p) {
  if (!fs.existsSync(p)) fail(`missing ${path.relative(process.cwd(), p)} — run \`npx cap add android\` first`);
  return fs.readFileSync(p, 'utf8');
}

// Replace exactly once; throw if the pattern isn't there.
function replaceOnce(text, pattern, replacement, what) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!re.test(text)) fail(`could not patch ${what}: pattern ${re} not found`);
  return text.replace(re, replacement);
}

if (!fs.existsSync(path.resolve('android'))) fail('android/ not found — run `npx cap add android` first');

// ---- 1. AndroidManifest.xml: reminder permissions --------------------------------------
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
let xml = read(manifestPath);
const perms = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.VIBRATE',
  'android.permission.WAKE_LOCK'
];
for (const name of perms) {
  if (!xml.includes(`android:name="${name}"`)) {
    xml = replaceOnce(xml, '<application', `<uses-permission android:name="${name}" />\n    <application`, `manifest permission ${name}`);
  }
}
for (const name of perms) {
  if (!xml.includes(`android:name="${name}"`)) fail(`permission ${name} missing after patch`);
}
fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('Patched AndroidManifest.xml permissions.');

// ---- 2. Status-bar notification icon -----------------------------------------------------
const resDir = path.resolve('android/app/src/main/res');
if (!fs.existsSync(resDir)) fail('android/app/src/main/res not found');
const drawableDir = path.join(resDir, 'drawable');
fs.mkdirSync(drawableDir, { recursive: true });
fs.writeFileSync(path.join(drawableDir, 'ic_stat_flowlist.xml'), [
  '<?xml version="1.0" encoding="utf-8"?>',
  '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">',
  '  <path android:fillColor="#FFFFFF" android:pathData="M9,16.17L4.83,12l-1.42,1.41L9,19 21,7l-1.41,-1.41z"/>',
  '</vector>'
].join('\n'), 'utf8');

// ---- 3. app/build.gradle: version from CI + signing from env -----------------------------
const gradlePath = path.resolve('android/app/build.gradle');
let gradle = read(gradlePath);

if (gradle.includes(MARKER)) {
  console.log('build.gradle already configured; skipping.');
} else {
  gradle = replaceOnce(
    gradle,
    /versionCode\s+\d+/,
    'versionCode ((System.getenv("FLOWLIST_VERSION_CODE") ?: "1") as Integer)',
    'versionCode'
  );
  gradle = replaceOnce(
    gradle,
    /versionName\s+"[^"]*"/,
    'versionName (System.getenv("FLOWLIST_VERSION_NAME") ?: "1.0-local")',
    'versionName'
  );

  const signingBlock = `${MARKER}
    signingConfigs {
        release {
            def ksPath = System.getenv("FLOWLIST_KEYSTORE_PATH")
            if (ksPath) {
                storeFile file(ksPath)
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEYSTORE_PASSWORD")
            }
        }
    }
    buildTypes {`;
  gradle = replaceOnce(gradle, /\n\s*buildTypes\s*\{/, `\n    ${signingBlock}`, 'signingConfigs (before buildTypes)');
  gradle = replaceOnce(
    gradle,
    /(buildTypes\s*\{\s*release\s*\{)/,
    `$1\n            if (System.getenv("FLOWLIST_KEYSTORE_PATH")) {\n                signingConfig signingConfigs.release\n            }`,
    'release signingConfig'
  );

  for (const needle of ['FLOWLIST_VERSION_CODE', 'FLOWLIST_VERSION_NAME', 'signingConfigs {', 'signingConfig signingConfigs.release']) {
    if (!gradle.includes(needle)) fail(`build.gradle missing "${needle}" after patch`);
  }
  if (/storePassword\s+['"]/.test(gradle)) fail('build.gradle contains a hardcoded storePassword');
  fs.writeFileSync(gradlePath, gradle, 'utf8');
  console.log('Configured build.gradle: CI versionCode + env-based release signing.');
}
