# Phalanx VR — Dual-Hand 24-Segment Finger Keyboard

A WebXR (VR & Mixed Reality) and MediaPipe AI 3D hand-tracking testbed for typing using **12 buttons arranged across the phalanx segments of each hand** (24 segments total, excluding the thumbs), covering the entire **A–Z alphabet, Space, and Period (`.`)**.

Built with **React 19**, **TypeScript**, **Three.js (WebXR)**, **Dual-Engine AI Hand Tracking** (**MediaPipe `@mediapipe/tasks-vision`** with local WASM + **TensorFlow.js `@tensorflow-models/hand-pose-detection`** pure JS/WebGL fallback), and **Tailwind CSS**.

> **Live App:** **[https://thumb-finger-keyboard.ai.studio](https://thumb-finger-keyboard.ai.studio)**
>
> **Documentation:**
> - **[System Report & Architecture (with Screenshots)](./docs/SYSTEM_REPORT.md)** — Full technical explanation of the 3-version architecture, kinematics, translucent thumb design, dual-engine AI tracking, and visual walkthrough.
> - **[User Guide & How-to-Use Instructions](./docs/USER_GUIDE.md)** — Step-by-step instructions for Meta Quest 3, Samsung S25 Edge (Android Chrome), and Lenovo Legion 5 PC.

---

## 1. Button Layout (24 Phalanx Segments)

Each of the four non-thumb fingers has **3 phalanges** (Distal, Intermediate, Proximal). Every 3D keycap is placed dynamically at the **exact 3D midpoint** between its two anatomical joints and offset slightly onto the **palmar (inner) face** so each thumb can naturally reach across and tap any segment.

### Right Hand (12 Buttons: `A`–`K` + `Space`)

| Button | Finger | Segment | WebXR Joint Midpoint (`XRHandJoint`) | MediaPipe Landmarks |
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

### Left Hand (12 Buttons: `L`–`Q`, Dynamic Ring `R`–`Z`, and Little `RST`/`UVW`/`XYZ` Toggles)

| Button | Finger | Segment | WebXR Joint Midpoint (`XRHandJoint`) | MediaPipe / TF.js | Layer Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **L** | Index | Distal (Tip) | `index-finger-phalanx-distal` ↔ `index-finger-tip` | `#7` ↔ `#8` | Always **`L`** |
| **M** | Index | Intermediate | `index-finger-phalanx-intermediate` ↔ `index-finger-phalanx-distal` | `#6` ↔ `#7` | Always **`M`** |
| **N** | Index | Proximal (Base) | `index-finger-phalanx-proximal` ↔ `index-finger-phalanx-intermediate` | `#5` ↔ `#6` | Always **`N`** |
| **O** | Middle | Distal (Tip) | `middle-finger-phalanx-distal` ↔ `middle-finger-tip` | `#11` ↔ `#12` | Always **`O`** |
| **P** | Middle | Intermediate | `middle-finger-phalanx-intermediate` ↔ `middle-finger-phalanx-distal` | `#10` ↔ `#11` | Always **`P`** |
| **Q** | Middle | Proximal (Base) | `middle-finger-phalanx-proximal` ↔ `middle-finger-phalanx-intermediate` | `#9` ↔ `#10` | Always **`Q`** |
| **R / U / X** | Ring | Distal (Tip) | `ring-finger-phalanx-distal` ↔ `ring-finger-tip` | `#15` ↔ `#16` | Outputs **`R`** (RST), **`U`** (UVW), or **`X`** (XYZ) |
| **S / V / Y** | Ring | Intermediate | `ring-finger-phalanx-intermediate` ↔ `ring-finger-phalanx-distal` | `#14` ↔ `#15` | Outputs **`S`** (RST), **`V`** (UVW), or **`Y`** (XYZ) |
| **T / W / Z** | Ring | Proximal (Base) | `ring-finger-phalanx-proximal` ↔ `ring-finger-phalanx-intermediate` | `#13` ↔ `#14` | Outputs **`T`** (RST), **`W`** (UVW), or **`Z`** (XYZ) |
| **RST** | Little | Distal (Tip) | `pinky-finger-phalanx-distal` ↔ `pinky-finger-tip` | `#19` ↔ `#20` | Switches Left Ring finger to **`R, S, T`** |
| **UVW** | Little | Intermediate | `pinky-finger-phalanx-intermediate` ↔ `pinky-finger-phalanx-distal` | `#18` ↔ `#19` | Switches Left Ring finger to **`U, V, W`** |
| **XYZ** | Little | Proximal (Base) | `pinky-finger-phalanx-proximal` ↔ `pinky-finger-phalanx-intermediate` | `#17` ↔ `#18` | Switches Left Ring finger to **`X, Y, Z`** |

### Anatomical Hand Orientation & Translucent Thumb
- **Palm Facing Face / Camera**: Both hands face the viewer (`+Z`) with keycaps seated on the palmar face of every phalanx segment.
- **Right Hand**: Thumb positioned on the **right side (`+X`)**; Index → Little runs right-to-left.
- **Left Hand**: Thumb positioned on the **left side (`-X`)**; Index → Little runs left-to-right.
- **Translucent Thumb Shaft / Opaque Thumb Tip**: The thumb tip (`#4`) and proximity halo remain **100% opaque** for precise visual targeting, while the rest of the thumb connected to the palm (joints `#1–#3` and thumb bones) is **semi-transparent** so it never obscures the letter keycaps while reaching across the hand.

---

## 2. How to Use

### Landing Page (2D & In-VR)
The app opens in a 3D/VR spatial lobby containing **three curved portal cards** and a Mixed Reality toggle:
- **Version 1 — Native WebXR Hand Tracking**: Uses the browser/headset's native `XRHand` 25-joint tracking API.
- **Version 2 — MediaPipe AI**: Uses local exact-version WASM `HandLandmarker` (with automatic TF.js failover).
- **Version 3 — TensorFlow.js HandPose**: Pure JavaScript/WebGL HandPose (`runtime: 'tfjs'`, zero MediaPipe WASM). Defaults to the **Rear Camera (`environment`)** and automatically falls back to the **Front Camera (`user`)** if no rear camera is available.

**Auto Demo**, **Mixed Reality (MR)**, and **Return to Landing (`← Landing`)** are available in **every version (V1, V2, and V3)** — both as 3D spatial buttons below the VR console and in the collapsible bottom dock.

You can select any version using five input modes:
1. **Gaze Dwell**: Center reticle fills over `1.15s` when looking at a card or console button (always active in VR; toggleable via `Gaze` in the bottom dock on desktop/mobile).
2. **VR Controllers**: Aim the laser pointer and pull the trigger (`selectstart`).
3. **Native WebXR Hand Tracking**: Physically poke a 3D button with your index tip, or pinch thumb + index while aiming your hand ray.
4. **AI Hand Tracking**: Enable `AI Select` on the Landing Page, point with your index finger, and pinch thumb + index to activate.
5. **Mouse / Touch / Keyboard**: Click any 3D portal card, 3D console button, 3D finger keycap, or press `1`, `2`, `3` on the landing page.

### Mixed Reality (MR) Toggle
Toggle **Mixed Reality** from the 3D VR Landing Page, the 3D Workspace Console (`MR: Off / On`), or the bottom control dock:
- **On Meta Quest 3**: Switches the WebXR session to `immersive-ar` color passthrough and hides the opaque VR studio room so the floating typing console and 24-button hand overlays appear directly over your real room.
- **On Samsung S25 Edge & PC**: Makes the WebGL canvas transparent (`alpha: true`), hides the VR studio room, and renders your live front/rear camera stream behind the 3D scene (sharing the active camera stream cleanly with MediaPipe when in Version 2).

### Device-Specific Quick Start

#### Meta Quest 3
1. Open **[https://thumb-finger-keyboard.ai.studio](https://thumb-finger-keyboard.ai.studio)** in the **Meta Quest Browser**.
2. Enable **Hand Tracking** in Quest Settings → Movement Tracking.
3. Click **Enter VR** (or toggle **MR: On** first and click **Enter MR** for color passthrough).
4. Select **Version 1 (Native WebXR)** via Gaze, Controller, or Hand poke/pinch.
5. Hold your palms facing up (within ±45° of horizontal by default, adjustable via **Settings / Elevation**) and tap finger segments with each hand's thumb (or cross-tap with the opposite index tip). Adjust **Tap Threshold** (`12–35 mm`) in the dock if needed.

#### Samsung S25 Edge (Android Chrome)
1. Open **[https://thumb-finger-keyboard.ai.studio](https://thumb-finger-keyboard.ai.studio)** in **Chrome** or **Samsung Internet**.
2. Launch **Version 2 (AI Vision)** and grant camera permission.
3. By default, **Engine: Auto** runs **MediaPipe** using locally bundled WASM (`public/mediapipe-wasm`) with the **CPU (XNNPACK SIMD)** delegate on Android (preventing Android Chrome's dual-WebGL2 GPU context conflict with Three.js) and automatically fails over to **TensorFlow.js HandPose (`runtime: 'tfjs'`)** if MediaPipe WASM cannot initialize.
4. You can also tap the **Engine** (`Auto` / `TF.js` / `MP`) button in the bottom dock at any time to run **pure TensorFlow.js (`TF.js`)** directly with zero MediaPipe WASM dependency.
5. Use **Front / Rear** (`SwitchCamera`) to pick between selfie view or outward passthrough view, and toggle **MR: On** for a full-screen mixed-reality overlay.
6. Use **Gaze: On** if testing inside a mobile VR viewer.

#### Lenovo Legion 5 PC (RTX 3060)
- **Interactive 3D Simulator**: Click any of the 24 keycaps in 3D, click keys in the Left/Right dock strip, type `A–Z`, `Space`, `.`, or `Backspace` on your physical keyboard, or press **Demo** to watch both virtual thumbs type the active practice phrase (including automatic `UVW`/`XYZ` toggle presses).
- **Webcam AI Tracking**: Launch **Version 2 (AI MediaPipe)** to track both real hands with your laptop webcam.
- **PCVR**: Connect Quest 3 via Quest Link / Air Link and click **Enter VR** or **Enter MR** in Chrome/Edge.

---

## 3. How to Implement & Architecture

### Project Structure

```text
src/
├── App.tsx                         # Root React shell, isolated WebGL mount, MR passthrough video, Top Bar
├── index.css                       # Tailwind v4 setup and studio typography tokens
├── data/
│   └── keyboardLayout.ts           # Single source of truth for all 24 buttons, XR/MP joint pairs, & phrases
├── engine/
│   ├── vrSceneManager.ts           # Three.js + WebXR lifecycle, VR/MR sessions, multi-modal raycasting, loop
│   ├── handRig.ts                  # Parameterized PhalanxHandKeyboardRig (Right & Left hands + simulator)
│   ├── mediapipeTracker.ts         # @mediapipe/tasks-vision HandLandmarker 2-hand 3D metric projection
│   ├── textures.ts                 # Procedural high-DPI CanvasTextures (keycaps, cards, console, floor)
│   └── sound.ts                    # Procedural Web Audio API tactile switch & chord synthesizer
└── components/
    ├── ControlDock.tsx             # Collapsible bottom dock (zero viewport occlusion)
    └── LayoutGuideModal.tsx        # Tabular 24-button reference & hardware instructions modal
```

### Key Implementation Details

#### 1. Exact Phalanx Midpoint & Palmar Orientation (`src/engine/handRig.ts`)
Both hands share a canonical 21-landmark topology (matching MediaPipe `0..20`, populated from WebXR `XRHand` via `XR_JOINT_FOR_LANDMARK`). For every frame:
1. **Palm Normal**: Computed from wrist (`#0`), index MCP (`#5`), and pinky MCP (`#17`) with palms facing `+Z` (Right thumb on `+X`, Left thumb on `-X`):
   - **Right Hand**: `normalize((p5 - p0) × (p17 - p0))`
   - **Left Hand**: `normalize((p17 - p0) × (p5 - p0))`
   Both point strictly out of the **palmar (inner) face** toward the user's face/camera.
2. **Segment Midpoint & Basis**: For each button `(jointA, jointB)`:
   - `midpoint = (jointA + jointB) * 0.5`
   - `boneDir = normalize(jointB - jointA)`
   - Orthogonal frame `(side, boneDir, orthoNormal)` aligns the keycap flush with the finger bone.
   - The keycap is offset by `+9 mm * handScale` along `orthoNormal` so it sits cleanly on the inner finger pad without clipping into the bone mesh.
   - Keycap scale adapts proportionally to the user's real phalanx length (`clamp((segLen / 0.028) * 0.92, 0.62, 1.15)`).

#### 2. Tap Detection, Hysteresis & Debounce (`PhalanxHandKeyboardRig.evaluateTaps`)
To eliminate false double-taps when the thumb glides past neighboring segments:
- **Active Tappers**: Right-hand buttons check distance from `rightThumbTip` (and `leftIndexTip` if visible); left-hand buttons check `leftThumbTip` (and `rightIndexTip` if visible).
- **Single-Winner Selection**: Only the single closest unpressed button below `thresholdMeters` (default `19 mm`, adjustable `12–35 mm`) fires per frame.
- **Hysteresis Release**: A pressed button does not re-arm until the fingertip retreats beyond `thresholdMeters * 1.48`.
- **Cooldown**: `260 ms` per-button debounce prevents micro-jitter chatter.

#### 3. Zero-Allocation Left-Hand Layer Switching (`UVW` & `XYZ`)
When constructing `PhalanxHandKeyboardRig('left')`, each Left Index button pre-generates and caches three `CanvasTexture` maps (`baseTex` for `L/M/N`, `uvwTex` for `U/V/W`, `xyzTex` for `X/Y/Z`), and the `UVW`/`XYZ` toggle buttons cache active/inactive textures. Tapping Left Little Distal (`UVW`) or Intermediate (`XYZ`) swaps material `.map` pointers immediately with zero runtime canvas allocation or GC pauses.

#### 4. Native WebXR vs. Dual-Engine AI Tracking (`vrSceneManager.ts` & `mediapipeTracker.ts`)
- **Native WebXR**: Reads `session.inputSources` where `source.hand` is defined, querying `xrFrame.getJointPose(source.hand.get(jointName), refSpace)` for all 21 mapped joints per hand in real room-scale meters.
- **Engine A — MediaPipe (`@mediapipe/tasks-vision`)**: Loads exact-version WASM binaries locally from `/mediapipe-wasm` (no CDN version mismatch or CORS blocks). Uses `delegate: 'CPU'` (XNNPACK SIMD) on Android Chrome to avoid Adreno/Mali WebGL2 contention with Three.js, and GPU→CPU fallback on desktop. The hidden `<video>` element is mounted in `document.body` (`2x2px`, `opacity: 0.001`, `playsinline`) so Android Chrome never suspends video frame decoding.
- **Engine B — TensorFlow.js HandPose (`@tensorflow-models/hand-pose-detection`, `runtime: 'tfjs'`)**: Pure JavaScript/WebGL/CPU alternative with zero MediaPipe WASM dependency. Runs asynchronously via `estimateHands()` (returning the same 21 2D + 3D landmarks) and automatically activates in `Auto` mode if MediaPipe fails—or can be chosen manually via the `Engine` dock toggle.
- **3D Metric Anchoring**: Both engines output metric 3D world landmarks (meters relative to the wrist), anchored in camera-local space using normalized 2D wrist coordinates at `~0.45 m` reach and smoothed via exponential damping (`THREE.MathUtils.damp`, `λ = 18`).

#### 5. Mixed Reality (`immersive-ar` + Transparent WebGL)
- `WebGLRenderer` is created with `{ alpha: true }`.
- Toggling Mixed Reality sets `scene.background = null`, `scene.fog = null`, `renderer.setClearAlpha(0)`, and hides `labEnvGroup`.
- On headsets supporting `navigator.xr.isSessionSupported('immersive-ar')` (such as Meta Quest 3), entering XR or toggling MR requests an `'immersive-ar'` session for hardware color passthrough. Outside a headset, `App.tsx` renders a full-bleed `<video>` passthrough layer behind the transparent WebGL canvas, reusing MediaPipe's existing `MediaStream` when active.

---

## 4. Local Development & Build

```bash
# Install dependencies
npm install

# Run local development server (port 3000)
npm run dev

# Type-check
npm run lint

# Production build
npm run build
```

> **Note on HTTPS:** Both **WebXR** (`navigator.xr`) and **Camera Access** (`navigator.mediaDevices.getUserMedia` for MediaPipe / MR passthrough) require a secure context (`https://` or `http://localhost`). When testing on a Meta Quest 3 or Samsung S25 Edge over LAN, serve via HTTPS or deploy to an HTTPS URL.
