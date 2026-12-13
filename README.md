# PhalanxXR — Multi-Stack Spatial Thumb-to-Finger AR/XR Keyboard

Spatial thumb-to-finger keyboard and typing evaluation platform built on **Three.js XR**, **A-Frame**, **MindAR**, and **AR.js**, supporting both **1-Hand T9** (`meizano/thumb-finger-typing`) and **2-Hand A–Z** (`meizano/thumb-finger-keyboard`) layouts across **3D Simulator**, **MediaPipe**, **OpenXR / WebXR**, and **MMPose** hand tracking.


## Live WebXR Demos (GitHub Pages)

- **PhalanxXR (`main`):** https://meizano.github.io/thumb-finger-keyboard/
- **PhalanxVR Legacy (`legacy`):** https://meizano.github.io/thumb-finger-keyboard/legacy/

## Meta Quest 2 & 3 Sideload APKs (GitHub Releases)

- **Latest Release:** https://github.com/meizano/thumb-finger-keyboard/releases/latest
- **PhalanxXR APK:** https://github.com/meizano/thumb-finger-keyboard/releases/latest/download/PhalanxXR-quest-release.apk
- **PhalanxVR Legacy APK:** https://github.com/meizano/thumb-finger-keyboard/releases/latest/download/PhalanxVR-Legacy-quest-release.apk

## Repository Structure

| Path | Description |
| :--- | :--- |
| `/` (root) | **PhalanxXR (`main`)** — Multi-stack React 19 + Vite 8 + TypeScript + Three.js spatial keyboard with 1-Hand T9 & 2-Hand A–Z modes, translucent thumb shaft, cross-hand index-tip tapping, live WebXR/OpenXR hand tracking, floating 3D XR Console, 1.15s Gaze Dwell reticle, Front/Rear camera toggle, k-NN calibration, and WPM/TER/KSPC metrics. |
| `/forks/thumb-finger-keyboard-legacy/` | **Alternate Fork** — Full standalone snapshot of the previous `meizano/thumb-finger-keyboard` (`dbef3f49d2601fea1093134137a8ad247d110950`) preserved in-repo. |
| `/android-quest/` | **Meta Quest 2 & 3 Release APK** — Offline Android WebView + WebXR wrapper project for sideloading via SideQuest or `adb install`. |
| `/scripts/build-quest-apk.sh` | Local one-command release APK build script for Meta Quest 2 & 3. |
| `/scripts/publish-github.sh` | Preserves previous `origin/main` as `legacy-v1` branch and pushes this project as `main`. |

## Quick Start (PhalanxXR)

```bash
npm install
npm run dev
```

Run pure engine unit tests:

```bash
npx tsx --test src/engine/thumbEngine.test.ts
```

## Meta Quest 2 & 3 Sideload APKs

Both apps use distinct Android package IDs (`com.phalanxxr.quest` and `com.phalanxvr.legacy.quest`), so they install **side-by-side** on the same Meta Quest 2 / Quest 3 / Quest 3S headset:

```bash
# 1. Build PhalanxXR (main) release APK
bash scripts/build-quest-apk.sh
adb install -r release/PhalanxXR-quest-release.apk

# 2. Build PhalanxVR Legacy (forks/thumb-finger-keyboard-legacy) release APK
bash scripts/build-legacy-quest-apk.sh
adb install -r release/PhalanxVR-Legacy-quest-release.apk
```

Or run the included GitHub Actions workflow (`.github/workflows/build-quest-apk.yml`) to download **both** signed release APK artifacts directly from GitHub (`PhalanxXR-quest-release-apk` and `PhalanxVR-Legacy-quest-release-apk`).

## Publishing & Syncing `main` and the Alternate Fork

### Initial Publish (Replace `main`, Keep Previous Repo on `legacy-v1`)

```bash
bash scripts/publish-github.sh
```

### Syncing Changes Between `main` and `legacy-v1` / Separate Fork Repo

- **Push edits made inside `forks/thumb-finger-keyboard-legacy/` back to the `legacy-v1` branch (or a separate fork repo):**
  ```bash
  git subtree push --prefix=forks/thumb-finger-keyboard-legacy origin legacy-v1
  # Or to a separate repository:
  # git subtree push --prefix=forks/thumb-finger-keyboard-legacy https://github.com/meizano/<fork-repo>.git main
  ```
- **Pull new commits made on the `legacy-v1` branch (or a separate fork repo) into `forks/thumb-finger-keyboard-legacy/` on `main`:**
  ```bash
  git subtree pull --prefix=forks/thumb-finger-keyboard-legacy origin legacy-v1 --squash
  ```
- **Sync `main` itself between local clones / another remote repo:**
  ```bash
  git pull --rebase origin main
  git push origin main
  ```

