# PhalanxXR — Meta Quest 2 & 3 Release APK Sideload Guide

## Option 1: Build Release APK Automatically via GitHub Actions (No Local Android SDK Needed)
1. Push this project to GitHub.
2. Open the **Actions** tab → **Build Meta Quest 2 & 3 Release APK** → click **Run workflow**.
3. Download the **`PhalanxXR-quest-release-apk`** artifact (`PhalanxXR-quest-release.apk`).
4. Sideload onto Meta Quest 2 or Meta Quest 3:
   - **ADB**: `adb install -r PhalanxXR-quest-release.apk`
   - **SideQuest**: Drag & drop `PhalanxXR-quest-release.apk` onto SideQuest.
5. On Quest, open **App Library → Unknown Sources → PhalanxXR**.

## Option 2: Build Locally (Requires JDK 17, Android SDK, and Gradle 8.7+)
```bash
chmod +x scripts/build-quest-apk.sh
./scripts/build-quest-apk.sh
adb install -r release/PhalanxXR-quest-release.apk
```

## Option 3: Instant Install via Meta Quest Browser (Full OpenXR Hand Tracking + Passthrough)
Open the hosted PhalanxXR HTTPS URL in **Meta Quest Browser** on Quest 2 or Quest 3, tap the **Install App** button (or address bar install icon) to add PhalanxXR to your Quest App Library, then tap **Enter XR** for native OpenXR `XRHand` hand tracking and MR passthrough.
