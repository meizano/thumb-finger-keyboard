# Phalanx VR — User Guide & Instructions

Welcome to **Phalanx VR**, a dual-hand 24-button phalanx finger keyboard for **Meta Quest 3**, **Samsung S25 Edge (Android Chrome)**, and **PC**.

> **Important Requirement (HTTPS):** WebXR (`navigator.xr`) and camera access (`getUserMedia`) require a secure context (`https://` or `http://localhost`). Always open the app over **HTTPS** when testing on Meta Quest 3 or Samsung S25 Edge.

---

## 1. Starting at the 3D / VR Landing Page

When you open the app, you start in the **3D/VR Landing Page** with **three version cards** and a **Mixed Reality** toggle:

![Phalanx VR 3D Landing Page](./screenshots/01-landing-page.png)

### Choosing a Version
| Version | Tracking Engine | Best For | Default Camera |
| :--- | :--- | :--- | :--- |
| **Version 1: Native WebXR** | Browser/Headset `XRHand` (25 joints) | **Meta Quest 3** (VR & Mixed Reality) + PC Simulator | N/A (Headset optical tracking) |
| **Version 2: MediaPipe AI** | Local WASM MediaPipe (auto TF.js failover) | **Desktop Webcam** & Mobile Chrome | Front Camera (`user`) |
| **Version 3: TF.js HandPose** | Pure TensorFlow.js (`runtime: 'tfjs'`) | **Samsung S25 Edge (Android Chrome)** | **Rear Camera** (falls back to Front Camera if unavailable) |

### 5 Ways to Select Buttons & Versions (In-VR or 2D)
1. **Gaze Dwell**: Aim the center dot at any 3D card or console button for `1.15 seconds` until the ring fills. *(Always active inside VR; enable via **Gaze: On** in the bottom dock on desktop/mobile.)*
2. **VR Controllers**: Point your controller laser ray at a card or button and pull the **Trigger**.
3. **Native WebXR Hands**: Physically **poke** a 3D card/button with your index fingertip, or aim your hand ray and **pinch** thumb + index finger together.
4. **AI Hand Pointer**: On the Landing Page, click **AI Select: On**, point with your index finger, and **pinch** thumb + index to click.
5. **Mouse / Touch / Keyboard**: Click any 3D card, 3D console button, or bottom dock button—or press **`1`**, **`2`**, or **`3`** on your keyboard from the Landing Page.

### Returning to the Landing Page
From inside **Version 1**, **Version 2**, or **Version 3**, return to the Landing Page at any time using:
- The 3D **`← Landing`** button mounted below the floating VR typing terminal.
- The **`Landing`** button in the bottom dock or top navigation bar.
- The **`Esc`** key on a physical keyboard.

---

## 2. How to Type on the 24-Button Finger Keyboard

Hold both hands up with your **palms facing your face / camera**:
- **Right Hand**: Your right thumb sits on the **right side**. Tap your right finger segments with your right thumb (or opposite index tip).
- **Left Hand**: Your left thumb sits on the **left side**. Tap your left finger segments with your left thumb (or opposite index tip).
- Notice that the **thumb tip is solid/opaque** so you can aim precisely, while the **thumb shaft connected to your palm is semi-transparent** so you can always see the letters behind it.

![Close-up of dual hands showing translucent thumb shafts, opaque thumb tips, and Left Hand UVW layer](./screenshots/03-closeup-left-uvw-layer.png)

### Right Hand Layout (`A`–`K` + `Space`)
- **Index**: `A` (Tip) · `B` (Middle) · `C` (Base)
- **Middle**: `D` (Tip) · `E` (Middle) · `F` (Base)
- **Ring**: `G` (Tip) · `H` (Middle) · `I` (Base)
- **Little**: `J` (Tip) · `K` (Middle) · **`Space`** (Base)

### Left Hand Layout (`L`–`Q`, Dynamic Ring `R`–`Z`, Little Toggles)
- **Index**: `L` (Tip) · `M` (Middle) · `N` (Base)
- **Middle**: `O` (Tip) · `P` (Middle) · `Q` (Base)
- **Ring** *(changes according to Little finger toggle)*:
  - When **`RST`** is active *(default)*: **`R`** (Tip) · **`S`** (Middle) · **`T`** (Base)
  - When **`UVW`** is active: **`U`** (Tip) · **`V`** (Middle) · **`W`** (Base)
  - When **`XYZ`** is active: **`X`** (Tip) · **`Y`** (Middle) · **`Z`** (Base)
- **Little** *(layer selector toggles)*:
  - **`RST`** (Tip: `phalanx-distal ↔ tip`) → switches Left Ring to `R, S, T`
  - **`UVW`** (Middle: `phalanx-intermediate ↔ phalanx-distal`) → switches Left Ring to `U, V, W`
  - **`XYZ`** (Base: `phalanx-proximal ↔ phalanx-intermediate`) → switches Left Ring to `X, Y, Z`

#### Example: Typing the Word `WORLD`
1. Tap Left Little **`UVW`** (Middle segment) → Left Ring keys turn violet (`U`, `V`, `W`).
2. Tap Left Ring **`W`** (Base segment).
3. Tap Left Middle **`O`** (Tip segment).
4. Tap Left Little **`RST`** (Tip segment) → Left Ring keys switch back to green (`R`, `S`, `T`).
5. Tap Left Ring **`R`** (Tip segment).
6. Tap Left Index **`L`** (Tip segment).
7. Tap Right Middle **`D`** (Tip segment).

> Tip: Click **Guide** in the top navigation bar at any time to view the full 24-button reference table.

![Layout Guide Modal](./screenshots/07-layout-guide-modal.png)

---

## 3. Device-by-Device Instructions

### 3.1 Meta Quest 3 (VR & Mixed Reality)
1. Open the HTTPS app URL in the **Meta Quest Browser**.
2. Ensure **Hand Tracking** is enabled under Quest **Settings → Movement Tracking**.
3. Choose your environment before or after entering XR:
   - **VR Studio**: Click **Enter VR** in the top-right corner.
   - **Color Mixed Reality Passthrough**: Toggle **MR: On** first (then click **Enter MR**), or toggle **MR: On** while inside VR to switch seamlessly to `immersive-ar`.
4. Select **Version 1: Native WebXR** using Gaze Dwell, Touch Controllers, or Hand poke/pinch.
5. Hold your palms slightly toward you and tap finger segments with each thumb.
6. If taps feel too sensitive or require too much reach, adjust the **Tap (`12–35 mm`)** slider in the bottom dock (default `19 mm`).

![Version 1 Native WebXR Workspace](./screenshots/02-version1-native-webxr.png)

---

### 3.2 Samsung S25 Edge (Android Chrome)
1. Open the HTTPS app URL in **Chrome** (or Samsung Internet).
2. Tap **V3: TF.js HandPose** (recommended on Android Chrome — pure TensorFlow.js with zero MediaPipe WASM dependency).
3. Grant **Camera permission** when prompted.
   - Version 3 opens the **Rear Camera** by default so you can hold your hands in front of your phone.
   - If you prefer the selfie camera, tap **Rear / Front** in the bottom dock to flip cameras.
4. Tap **MR: On** to overlay the transparent 3D hands and typing console directly on top of your live full-screen camera view!
5. *(Optional)* You can also test **V2: MediaPipe AI** (which runs locally bundled WASM on Android's CPU XNNPACK delegate and automatically fails back to TF.js if needed). Use the **Engine** (`Auto` / `TF.js` / `MP`) button in the dock to compare engines live.

![Version 3 TensorFlow.js HandPose Workspace](./screenshots/06-version3-tfjs-handpose.png)

---

### 3.3 Lenovo Legion 5 PC (Desktop Simulator, Webcam AI, or PCVR)
- **3D Interactive Simulator (No Headset or Camera Needed)**:
  - Enter any version (**V1**, **V2**, or **V3**).
  - Click any of the 24 keycaps directly on the 3D hands, use the **Left (L–Z) / Right (A–K)** quick-tester strip in the dock, or type **`A–Z`**, **`Space`**, and **`Backspace`** on your physical keyboard to watch both virtual thumbs animate.
  - Drag the viewport to orbit the 3D camera, scroll to zoom, or click presets (**Ergonomic**, **Close-Up**, **Overview**, **Console**).
- **Webcam AI Tracking**:
  - Enter **V2: MediaPipe AI** (Front webcam) or **V3: TF.js HandPose** (automatically falls back from Rear to your laptop's Front webcam).
- **PCVR (Quest Link / Air Link)**:
  - Connect your Meta Quest 3 to the Legion 5 via Link/Air Link, open the app in Chrome/Edge, and click **Enter VR** or **Enter MR**.

---

## 4. Features Available in Every Version

### Auto Demo (V1, V2, and V3)
- Click **Auto Demo** on the 3D VR console or **Demo** in the bottom dock in **any version**.
- Both virtual hands automatically animate through the current practice phrase, pressing the real Left Little **`RST` / `UVW` / `XYZ`** toggle segments whenever needed.
- Click **Stop Demo** / **Stop** at any time to take back control.

![Auto Demo Typing](./screenshots/04-auto-demo-typing.png)

### Mixed Reality Toggle (V1, V2, and V3)
- Click **MR: Off / On** on the 3D Landing Page, the 3D Workspace Console, or the bottom dock.
- Hides the virtual lab room and makes the WebGL canvas transparent for real-world passthrough on Meta Quest 3 (`immersive-ar`) or live camera passthrough on Samsung S25 Edge / PC.

![Mixed Reality Mode](./screenshots/05-mixed-reality-mode.png)

---

## 5. Controls & Keyboard Shortcuts Reference

| Control / Shortcut | Action |
| :--- | :--- |
| `1`, `2`, `3` *(on Landing)* | Launch **Version 1 (WebXR)**, **Version 2 (MediaPipe)**, or **Version 3 (TF.js)** |
| `M` *(on Landing)* | Toggle **Mixed Reality** on/off |
| `H` *(on Landing)* | Collapse / expand bottom control dock |
| `Esc` *(in Workspace)* | Return to the Landing Page |
| `A`–`Z`, `Space`, `Backspace` | Simulate typing on the matching Right/Left phalanx keycap (auto-switches Left Ring `RST`/`UVW`/`XYZ`) |
| **Tap Slider (`12–35 mm`)** | Adjust fingertip-to-keycap activation distance for live hand tracking |
| **Front / Rear** | Flip between front-facing and rear-facing camera in V2 / V3 |
| **Engine (`Auto` / `TF.js` / `MP`)** | Switch AI tracking backend live in V2 / V3 |
| **Mirror icon** | Flip horizontal hand mirroring if left/right appears inverted for your camera angle |
| **Hide / Show Controls** | Collapse the bottom dock for a completely unobstructed 3D viewport |

---

## 6. Troubleshooting

- **Camera Standby banner appears on Android Chrome:**
  1. Verify the URL starts with **`https://`** (not `http://`).
  2. Check Chrome site settings (tap the lock/tune icon next to the address bar → **Permissions → Camera → Allow**).
  3. Use **Version 3 (TF.js HandPose)** or tap **Switch to TF.js Engine** in the banner.
- **Hands appear left/right swapped on camera:**
  - Tap the **Mirror** (`⇄`) button in the bottom dock to flip horizontal hand alignment.
- **Taps trigger accidentally or require pressing too close:**
  - Increase or decrease the **Tap (`12–35 mm`)** threshold slider in the bottom dock (`19–24 mm` is recommended for camera AI tracking; `15–19 mm` for Meta Quest 3 native `XRHand`).
- **Quest 3 enters VR instead of Mixed Reality:**
  - Toggle **MR: On** first (the top-right CTA updates to **Enter MR**), or toggle **MR: On** on the 3D console while inside the session.
