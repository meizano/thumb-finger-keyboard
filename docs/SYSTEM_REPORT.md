# Phalanx VR — System Architecture & Technical Report

**Project:** Phalanx VR — Dual-Hand 24-Segment Finger Keyboard Testbed  
**Target Hardware:** Meta Quest 3 (WebXR VR & Mixed Reality), Samsung S25 Edge (Android Chrome), Lenovo Legion 5 PC (Ryzen 7 5800H / GeForce RTX 3060 6 GB)  
**Tech Stack:** React 19, TypeScript, Three.js (WebXR), Google AI Edge MediaPipe (`@mediapipe/tasks-vision`), TensorFlow.js HandPose (`@tensorflow-models/hand-pose-detection`), Tailwind CSS v4, Web Audio API

---

## 1. Executive Summary

**Phalanx VR** is a cross-device 3D/VR/Mixed Reality typing testbed designed to evaluate **thumb-to-phalanx finger typing** using **12 buttons per hand** (24 segments total across both hands, excluding the thumbs). Every button sits dynamically at the **exact 3D midpoint** between two anatomical finger joints on the palmar (camera/face-facing) surface, enabling full **A–Z and Space** text entry in VR, Mixed Reality, mobile camera AR, and desktop simulation.

To support seamless testing across standalone headsets, Android smartphones, and PCs, the system is organized into **three selectable tracking versions** accessible from a unified **3D/VR Landing Page**:

1. **Version 1 — Native WebXR Hand Tracking (`native`)**: Reads real room-scale 25-joint `XRHand` poses directly on Meta Quest 3 (`immersive-vr` and `immersive-ar`).
2. **Version 2 — MediaPipe AI Vision (`ai`)**: Runs locally bundled exact-version MediaPipe WASM `HandLandmarker` (with automatic failover to TensorFlow.js) over any webcam or phone camera.
3. **Version 3 — TensorFlow.js HandPose (`tfjs`)**: Pure JavaScript/WebGL/CPU HandPose (`runtime: 'tfjs'`) with zero MediaPipe WASM dependency, built specifically for reliable **Android Chrome** execution. Defaults to the **Rear Camera** with automatic fallback to the **Front Camera** when no rear camera is present.

**Auto Demo**, **Mixed Reality (MR)**, and **Return to Landing (`← Landing`)** are available in **every version (V1, V2, and V3)** both inside the 3D VR workspace and in the collapsible 2D HUD dock.

---

## 2. Visual System Walkthrough

### 2.1 3D / VR Spatial Landing Page

The application opens in an architectural 3D calibration studio featuring **three curved spatial portal cards**, dual palm-facing preview hands, and a spatial **Mixed Reality** toggle. Users can select any version using **Gaze Dwell (1.15s)**, **VR Controllers**, **Native WebXR Hands (poke or thumb-index pinch)**, **AI Hand Pointer**, **Mouse/Touch**, or keyboard shortcuts (`1`, `2`, `3`).

![Phalanx VR 3D Landing Page showing Version 1 Native WebXR, Version 2 MediaPipe AI, and Version 3 TensorFlow.js HandPose portal cards](./screenshots/01-landing-page.png)

*Figure 1: 3D/VR Landing Page with three sculpted spatial portal cards, dual palm-facing anatomical preview hands, spatial Mixed Reality button, 3-zone top bar, and collapsible bottom control dock.*

---

### 2.2 Version 1 — Native WebXR Workspace

Entering **Version 1** presents the floating 3D spatial typing terminal with real-time **WPM**, **Accuracy**, **Last Input**, **Left Ring Layer state**, and **Thumb Proximity (mm)** telemetry. Directly below the screen are **7 interactive 3D spatial buttons**: `← Landing`, `MR: Off/On`, `Auto Demo`, `Backspace`, `Clear`, `Next Phrase`, and `Reset View` (which becomes `Start/Stop Cam` in Versions 2 and 3).

![Version 1 Native WebXR Workspace with 3D Typing Console and Dual Hands](./screenshots/02-version1-native-webxr.png)

*Figure 2: Version 1 (Native WebXR) workspace showing the floating 3D console, 7 spatial VR action buttons, dual palm-facing hands, and Right/Left interactive keycap tester dock.*

---

### 2.3 Anatomical Close-Up, Translucent Thumb & Dynamic Left Ring Layers

Each hand is rendered with the **palm facing the user's face/camera (`+Z`)**:
- **Right Hand**: Thumb positioned on the **right side (`+X`)**; Index → Little spans right-to-left (`A–C`, `D–F`, `G–I`, `J/K/Space`).
- **Left Hand**: Thumb positioned on the **left side (`-X`)**; Index → Little spans left-to-right (`L–N`, `O–Q`, dynamic Ring `R–T / U–W / X–Z`, and Little `RST / UVW / XYZ`).
- **Translucent Thumb Shaft / Opaque Thumb Tip**: The thumb tip (`#4`) and its contact halo are **100% opaque** for exact aiming, while the thumb joints and bones attached to the palm (`#1–#3` and thumb shaft cylinders) are **semi-transparent (`opacity: 0.22–0.26`, `depthWrite: false`)** so they never occlude letter keycaps behind the thumb.

![Close-up of dual hands with translucent thumb shafts, opaque thumb tips, and Left Hand UVW layer active](./screenshots/03-closeup-left-uvw-layer.png)

*Figure 3: Close-Up preset illustrating palm-facing orientation, right thumb on right / left thumb on left, translucent thumb shafts with opaque thumb tips, and Left Little `UVW` latched ON (switching Left Ring keycaps to `U`, `V`, `W`).*

---

### 2.4 Dual-Hand Auto Demo & Real-Time Typing Metrics

**Auto Demo** is available in **all three versions (V1, V2, V3)** from both the 3D console and the bottom dock. When activated, it compiles the active practice phrase into an anatomical tap queue—automatically inserting Left Little **`RST`**, **`UVW`**, and **`XYZ`** toggle taps whenever a character requires switching the Left Ring layer—and animates both virtual thumbs reaching across their palms to press each phalanx segment with synthesized tactile audio.

![Auto Demo actively typing a phrase with animated virtual thumbs and live WPM/Accuracy metrics](./screenshots/04-auto-demo-typing.png)

*Figure 4: Dual-Hand Auto Demo typing live into the 3D spatial terminal with real-time character color verification (green = accurate, amber = cursor), WPM, and accuracy metrics.*

---

### 2.5 Mixed Reality (MR) Passthrough Mode

Toggling **Mixed Reality (`MR: On`)** hides the opaque VR studio floor, dais, and perimeter columns, clears the WebGL scene background and fog, and sets `renderer.setClearAlpha(0)`:
- **Meta Quest 3**: Automatically switches or launches a WebXR `immersive-ar` session for native hardware color passthrough.
- **Samsung S25 Edge & Desktop PC**: Renders the transparent 3D hands and typing console directly over a live full-screen browser camera `<video>` passthrough feed (reusing the active AI tracking stream without opening the camera twice, or displaying a subtle passthrough grid if no camera is attached).

![Mixed Reality mode with studio room hidden and transparent WebGL canvas over passthrough layer](./screenshots/05-mixed-reality-mode.png)

*Figure 5: Mixed Reality mode (`MR: On`) hiding the virtual studio environment so the floating typing console and 24-button hands float directly over the passthrough backdrop.*

---

### 2.6 Version 3 — TensorFlow.js HandPose (Android Chrome & Rear Camera)

**Version 3** is dedicated to **TensorFlow.js HandPose (`@tensorflow-models/hand-pose-detection`, `runtime: 'tfjs'`)**, running entirely in JavaScript/WebGL/CPU with **zero MediaPipe WASM dependency**. On launch it requests the **Rear Camera (`facingMode: { exact: 'environment' }`)** and automatically falls back to the **Front Camera (`user`)** on laptops or front-camera-only devices. If no camera is present or permission is denied, the dual-hand 3D simulator and Auto Demo remain fully interactive.

![Version 3 TensorFlow.js HandPose workspace with violet header and camera/engine controls](./screenshots/06-version3-tfjs-handpose.png)

*Figure 6: Version 3 (TensorFlow.js HandPose) workspace showing violet theme branding, Rear/Front camera switcher, `TF.js` engine selector, Mixed Reality toggle, and Auto Demo.*

---

### 2.7 24-Button Dual-Hand Reference & Hardware Setup Modal

Clicking **Guide** in the top navigation bar opens the complete anatomical joint-midpoint reference table covering every WebXR `XRHandJoint` pair and MediaPipe/TF.js landmark pair for both hands, filterable by **Both Hands**, **Left Hand**, or **Right Hand**.

![Layout Guide modal showing complete 24-button joint midpoint mapping tables](./screenshots/07-layout-guide-modal.png)

*Figure 7: Interactive 24-Button Layout Guide modal listing exact WebXR joint pairs and AI landmark indices for both hands.*

---

## 3. System Architecture

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                       React 19 HUD Shell (src/App.tsx)                   │
│  • 3-Zone Top Bar (Brand, Landing/WebXR/MediaPipe/TF.js/Guide, XR CTA)  │
│  • Full-bleed MR Passthrough <video> Layer (z-0, behind transparent GL)  │
│  • Collapsible Bottom ControlDock & LayoutGuideModal                     │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ Imperative API + Throttled SceneSnapshot
┌───────────────────────────────▼──────────────────────────────────────────┐
│                 VRSceneManager (src/engine/vrSceneManager.ts)            │
│  • Three.js WebGLRenderer (alpha: true, ACESFilmic, XR local-floor)      │
│  • WebXR Session Manager (immersive-vr <-> immersive-ar MR switching)    │
│  • Multi-Modal Raycaster (Gaze Dwell, XR Controllers, XR Hands, AI, Ptr) │
│  • Dual-Hand Auto Demo Sequencer & Typing Metrics Engine (WPM/Accuracy)  │
└───────┬──────────────────────────┬──────────────────────────┬────────────┘
        │                          │                          │
        ▼                          ▼                          ▼
┌───────────────────┐  ┌───────────────────────┐  ┌────────────────────────┐
│ PhalanxHandRig ×2 │  │ Dual-Engine AI Tracker│  │ Procedural Assets      │
│ (handRig.ts)      │  │ (mediapipeTracker.ts) │  │ (textures.ts, sound.ts)│
│ • Right (A–K,SPC) │  │ • Engine A: MediaPipe │  │ • High-DPI Canvas      │
│ • Left (L–Q,      │  │   Local exact WASM    │  │   Keycaps (cached per  │
│   Ring R–Z,       │  │   Android CPU/XNNPACK │  │   RST/UVW/XYZ layer)   │
│   Little Toggles) │  │ • Engine B: TF.js     │  │ • 3D Portal Cards &    │
│ • Translucent     │  │   HandPose (zero WASM)│  │   Typing Console       │
│   Thumb Shaft +   │  │ • Rear -> Front Cam   │  │ • Web Audio API Synth  │
│   Opaque Tip (#4) │  │   Automatic Fallback  │  │   (Click/Chord FX)     │
└───────────────────┘  └───────────────────────┘  └────────────────────────┘
```

---

## 4. Complete 24-Button Anatomical Mapping

Every keycap is positioned at the exact 3D midpoint `(jointA + jointB) * 0.5` offset onto the palmar surface.

### 4.1 Right Hand (12 Buttons: `A`–`K` + `Space`)

| Button | Finger | Segment | WebXR Joint Pair (`XRHandJoint`) | AI Landmarks |
| :--- | :--- | :--- | :--- | :--- |
| **A** | Index | Distal (Tip) | `index-finger-phalanx-distal` ↔ `index-finger-tip` | `#7` ↔ `#8` |
| **B** | Index | Intermediate | `index-finger-phalanx-intermediate` ↔ `index-finger-phalanx-distal` | `#6` ↔ `#7` |
| **C** | Index | Proximal (Base) | `index-finger-phalanx-proximal` ↔ `index-finger-phalanx-intermediate` | `#5` ↔ `#6` |
| **D** | Middle | Distal (Tip) | `middle-finger-phalanx-distal` ↔ `middle-finger-tip` | `#11` ↔ `#12` |
| **E** | Middle | Intermediate | `middle-finger-phalanx-intermediate` ↔ `middle-finger-phalanx-distal` | `#10` ↔ `#11` |
| **F** | Middle | Proximal (Base) | `middle-finger-phalanx-proximal` ↔ `middle-finger-phalanx-intermediate` | `#9` ↔ `#10` |
| **G** | Ring | Distal (Tip) | `ring-finger-phalanx-distal` ↔ `ring-finger-tip` | `#15` ↔ `#16` |
| **H** | Ring | Intermediate | `ring-finger-phalanx-intermediate` ↔ `ring-finger-phalanx-distal` | `#14` ↔ `#15` |
| **I** | Ring | Proximal (Base) | `ring-finger-phalanx-proximal` ↔ `ring-finger-phalanx-intermediate` | `#13` ↔ `#14` |
| **J** | Little | Distal (Tip) | `pinky-finger-phalanx-distal` ↔ `pinky-finger-tip` | `#19` ↔ `#20` |
| **K** | Little | Intermediate | `pinky-finger-phalanx-intermediate` ↔ `pinky-finger-phalanx-distal` | `#18` ↔ `#19` |
| **Space** | Little | Proximal (Base) | `pinky-finger-phalanx-proximal` ↔ `pinky-finger-phalanx-intermediate` | `#17` ↔ `#18` |

### 4.2 Left Hand (12 Buttons: `L`–`Q`, Dynamic Ring `R`–`Z`, Little `RST` / `UVW` / `XYZ` Toggles)

| Button | Finger | Segment | WebXR Joint Pair (`XRHandJoint`) | AI Landmarks | Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **L** | Index | Distal (Tip) | `index-finger-phalanx-distal` ↔ `index-finger-tip` | `#7` ↔ `#8` | Outputs **`L`** |
| **M** | Index | Intermediate | `index-finger-phalanx-intermediate` ↔ `index-finger-phalanx-distal` | `#6` ↔ `#7` | Outputs **`M`** |
| **N** | Index | Proximal (Base) | `index-finger-phalanx-proximal` ↔ `index-finger-phalanx-intermediate` | `#5` ↔ `#6` | Outputs **`N`** |
| **O** | Middle | Distal (Tip) | `middle-finger-phalanx-distal` ↔ `middle-finger-tip` | `#11` ↔ `#12` | Outputs **`O`** |
| **P** | Middle | Intermediate | `middle-finger-phalanx-intermediate` ↔ `middle-finger-phalanx-distal` | `#10` ↔ `#11` | Outputs **`P`** |
| **Q** | Middle | Proximal (Base) | `middle-finger-phalanx-proximal` ↔ `middle-finger-phalanx-intermediate` | `#9` ↔ `#10` | Outputs **`Q`** |
| **R / U / X** | Ring | Distal (Tip) | `ring-finger-phalanx-distal` ↔ `ring-finger-tip` | `#15` ↔ `#16` | **`R`** (RST), **`U`** (UVW), or **`X`** (XYZ) |
| **S / V / Y** | Ring | Intermediate | `ring-finger-phalanx-intermediate` ↔ `ring-finger-phalanx-distal` | `#14` ↔ `#15` | **`S`** (RST), **`V`** (UVW), or **`Y`** (XYZ) |
| **T / W / Z** | Ring | Proximal (Base) | `ring-finger-phalanx-proximal` ↔ `ring-finger-phalanx-intermediate` | `#13` ↔ `#14` | **`T`** (RST), **`W`** (UVW), or **`Z`** (XYZ) |
| **RST** | Little | Distal (Tip) | `pinky-finger-phalanx-distal` ↔ `pinky-finger-tip` | `#19` ↔ `#20` | Switches Left Ring to **`R, S, T`** |
| **UVW** | Little | Intermediate | `pinky-finger-phalanx-intermediate` ↔ `pinky-finger-phalanx-distal` | `#18` ↔ `#19` | Switches Left Ring to **`U, V, W`** |
| **XYZ** | Little | Proximal (Base) | `pinky-finger-phalanx-proximal` ↔ `pinky-finger-phalanx-intermediate` | `#17` ↔ `#18` | Switches Left Ring to **`X, Y, Z`** |

---

## 5. Key Engineering Details

### 5.1 Palmar Normal & Adaptive Keycap Alignment (`src/engine/handRig.ts`)
Both hands share a canonical 21-landmark topology (`0..20`). Per frame, with palms facing `+Z` (Right thumb on `+X`, Left thumb on `-X`):
- **Right Hand Palmar Normal**: `normalize((p5 - p0) × (p17 - p0))` → points strictly out of the right palm toward the camera/face.
- **Left Hand Palmar Normal**: `normalize((p17 - p0) × (p5 - p0))` → points strictly out of the left palm toward the camera/face.
- Each keycap constructs an orthonormal frame `(side, boneDir, orthoNormal)` along its phalanx bone, offsets `+9 mm * handScale` onto the inner finger pad, and scales dynamically with the user's measured segment length (`clamp((segLen / 0.028) * 0.92, 0.62, 1.15)`).
- All alternate textures (`R/U/X`, `S/V/Y`, `T/W/Z` and active/inactive `RST`/`UVW`/`XYZ` toggles) are pre-generated at startup so toggling layers swaps `.map` pointers with zero runtime canvas allocation.

### 5.2 Tap Detection, Hysteresis & Debounce
To prevent false double-taps when a thumb glides near neighboring segments:
- **Active Tappers**: Right-hand buttons evaluate distance to `rightThumbTip` (plus `leftIndexTip` when both hands are visible); left-hand buttons evaluate `leftThumbTip` (plus `rightIndexTip`).
- **Single-Winner Selection**: Only the single closest unpressed button below `tapThresholdMm` (default `19 mm`, adjustable `12–35 mm`) activates per frame.
- **Hysteresis Release**: An activated keycap does not re-arm until the fingertip pulls back beyond `threshold * 1.48`.
- **Cooldown Debounce**: `260 ms` per-key debounce filters out sensor micro-jitter.

### 5.3 Android Chrome AI Hand Tracking Reliability (`src/engine/mediapipeTracker.ts`)
Standard MediaPipe web demos often fail on Android Chrome (e.g., Samsung S25 Edge). Phalanx VR resolves this through four targeted engineering measures:
1. **Local Exact-Version WASM Bundling**: Exact matching WASM binaries from `@mediapipe/tasks-vision` are served locally from `/mediapipe-wasm` (no CDN version mismatch or CORS blocks).
2. **Android CPU (XNNPACK SIMD) Delegate**: Android browsers default to `delegate: 'CPU'` for MediaPipe to avoid the Adreno/Mali dual-WebGL2 context conflict with Three.js.
3. **DOM-Mounted `playsinline` Video Element**: The camera `<video>` element is mounted invisibly in `document.body` (`2×2px`, `opacity: 0.001`) and awaited until `videoWidth > 0` so Android Chrome never suspends hardware video decoding.
4. **Pure TensorFlow.js HandPose (`runtime: 'tfjs'`)**: Built into **Version 3** (and automatic failover in **Version 2**), running asynchronously off-frame via `estimateHands()` using WebGL with automatic CPU fallback and zero MediaPipe WASM dependency.

---

## 6. Source File Inventory

| File | Responsibility |
| :--- | :--- |
| `src/App.tsx` | React root shell, 3-zone top bar, isolated WebGL container, MR camera passthrough layer, PiP preview |
| `src/data/keyboardLayout.ts` | Single source of truth for all 24 phalanx buttons, XR/AI joint mappings, layer resolution, phrases, snapshot types |
| `src/engine/vrSceneManager.ts` | Three.js + WebXR lifecycle, 3-card landing arc, 7-button VR console, multi-modal raycasting, Auto Demo runner |
| `src/engine/handRig.ts` | Parameterized dual-hand `PhalanxHandKeyboardRig`, translucent thumb / opaque tip, midpoint kinematics, tap hysteresis |
| `src/engine/mediapipeTracker.ts` | Dual-engine AI hand tracker (local MediaPipe WASM + TensorFlow.js HandPose), Rear-to-Front camera fallback |
| `src/engine/textures.ts` | High-DPI procedural `CanvasTexture` generators for keycaps, portal cards, VR console, spatial buttons, floor grid |
| `src/engine/sound.ts` | Procedural Web Audio API tactile mechanical switch clicks, hover cues, and completion chords |
| `src/components/ControlDock.tsx` | Collapsible bottom control dock (version launch, Left/Right tester strip, MR, Auto Demo, camera/engine controls) |
| `src/components/LayoutGuideModal.tsx` | Tabular 24-button joint mapping reference & hardware setup modal |
| `src/shims/mediapipe-hands.ts` | Minimal ESM shim allowing `@tensorflow-models/hand-pose-detection` (`runtime: 'tfjs'`) to bundle cleanly under Vite |
| `public/mediapipe-wasm/*` | Locally bundled exact-version MediaPipe Tasks Vision WASM binaries |
