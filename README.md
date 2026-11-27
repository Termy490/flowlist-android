# FlowList — Native Android 17 (One UI 9.0) Cloud APK Builder

1. Create a new GitHub repository and upload all files/folders from this unzipped folder (making sure `.github/workflows/build-android-apk.yml` is included).
2. Open the **Actions** tab in your GitHub repository — GitHub automatically compiles your signed `FlowList-Android.apk` in ~3 minutes.
3. Download `FlowList-Android.apk` from **Releases** (on the right side of your GitHub repo) onto your Samsung One UI 9.0 phone and install it.
4. Because `capacitor.config.json` points to your live Netlify URL (`https://clinquant-tiramisu-eea23e.netlify.app`), every future UI update deployed to Netlify appears **instantly** inside your Android app without reinstalling the APK!