import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KNNClassifier,
  OPEN_CLASS,
  ThumbTypeEngine,
  computeFeatures,
  featureVector,
  hidKeyToSegment,
  parseMMPoseKeypoints,
  phalanxPalmarPose,
  synthesizeHandLandmarks,
} from './gestureEngine';
import {
  DirectTwoHandKeyboard,
  KEY_BACK,
  KEY_SHIFT,
  KEY_SPACE,
  LEFT_PHALANX_SPECS,
  RIGHT_PHALANX_SPECS,
  ThumbT9Keyboard,
  computeTypingMetrics,
  phraseToT9Sequence,
} from './keyboardEngine';

test('HID key map adheres to P1-P9 -> 1-9, P10 -> Q/*, P11 -> 0, P12 -> W/#', () => {
  assert.equal(hidKeyToSegment('1'), 0);
  assert.equal(hidKeyToSegment('9'), 8);
  assert.equal(hidKeyToSegment('q'), 9);
  assert.equal(hidKeyToSegment('Q'), 9);
  assert.equal(hidKeyToSegment('*'), 9);
  assert.equal(hidKeyToSegment('0'), 10);
  assert.equal(hidKeyToSegment('w'), 11);
  assert.equal(hidKeyToSegment('#'), 11);
  assert.equal(hidKeyToSegment('z'), -1);
});

test('ThumbTypeEngine detects open palm -> 3 stable frames -> press -> hysteresis release -> re-arm', () => {
  const engine = new ThumbTypeEngine({ stableFrames: 3, openFrames: 2, cooldownMs: 0 });
  const openHand = synthesizeHandLandmarks('right', -1, 0);
  const touchP2 = synthesizeHandLandmarks('right', 1, 1);

  // Feed 2 open frames (arms)
  assert.deepEqual(engine.update(openHand, 100), []);
  assert.deepEqual(engine.update(openHand, 130), []);
  assert.equal(engine.armed, true);

  // Feed 2 touch frames: not stable yet
  assert.deepEqual(engine.update(touchP2, 160), []);
  assert.deepEqual(engine.update(touchP2, 190), []);
  assert.equal(engine.pressed, -1);

  // 3rd touch frame fires press on segment 1 (P2)
  const evs = engine.update(touchP2, 220);
  assert.equal(evs.length, 1);
  assert.equal(evs[0].type, 'press');
  assert.equal(evs[0].seg, 1);
  assert.equal(engine.armed, false);

  // Holding past longPressMs fires longpress
  const longEvs = engine.update(touchP2, 920);
  assert.equal(longEvs.length, 1);
  assert.equal(longEvs[0].type, 'longpress');
  assert.equal(longEvs[0].seg, 1);

  // Return to open palm releases and re-arms after 2 frames
  const relEvs = engine.update(openHand, 960);
  assert.equal(relEvs.length, 1);
  assert.equal(relEvs[0].type, 'release');
  assert.equal(relEvs[0].long, true);
  assert.equal(engine.armed, false);

  engine.update(openHand, 990);
  assert.equal(engine.armed, true);
});

test('KNNClassifier learns synthetic P1..P12 + OPEN poses accurately', () => {
  const knn = new KNNClassifier(5);
  for (let seg = 0; seg < 12; seg++) {
    for (let i = 0; i < 6; i++) {
      const lm = synthesizeHandLandmarks('right', seg, 1, { pitchDeg: 0, yawDeg: 0, rollDeg: 0 }, 0.002);
      knn.add(featureVector(computeFeatures(lm)), seg);
    }
  }
  for (let i = 0; i < 6; i++) {
    const lm = synthesizeHandLandmarks('right', -1, 0, { pitchDeg: 0, yawDeg: 0, rollDeg: 0 }, 0.002);
    knn.add(featureVector(computeFeatures(lm)), OPEN_CLASS);
  }

  const testP5 = computeFeatures(synthesizeHandLandmarks('right', 4, 1));
  const predP5 = knn.predict(featureVector(testP5));
  assert.equal(predP5.label, 4);
  assert.ok(predP5.confidence >= 0.8);

  const testOpen = computeFeatures(synthesizeHandLandmarks('right', -1, 0));
  const predOpen = knn.predict(featureVector(testOpen));
  assert.equal(predOpen.label, OPEN_CLASS);
});

test('ThumbT9Keyboard multi-tap, case cycling, backspace, space, and long-press menu/enter work', () => {
  const kb = new ThumbT9Keyboard({ multitapMs: 900 });
  // Starts in 'Abc' mode: tap P2 twice within 900ms -> 'B'
  kb.tap(1, 1000);
  kb.tap(1, 1200);
  assert.equal(kb.pendingChar(), 'B');

  // Tap P4 once -> commits 'B' (and auto-switches to 'abc'), starts 'g'
  kb.tap(3, 1400);
  kb.tap(3, 1550); // 'h'
  kb.commit();
  assert.equal(kb.text, 'Bh');
  assert.equal(kb.caseName, 'abc');

  // Space & Shift -> 'Abc' -> 'ABC' -> '123'
  kb.tap(KEY_SPACE, 2000);
  assert.equal(kb.text, 'Bh ');

  kb.tap(KEY_SHIFT, 2100); // Abc
  kb.tap(KEY_SHIFT, 2200); // ABC
  kb.tap(KEY_SHIFT, 2300); // 123
  assert.equal(kb.caseName, '123');
  kb.tap(0, 2400); // '1'
  assert.equal(kb.text, 'Bh 1');

  // Backspace deletes '1'
  kb.tap(KEY_BACK, 2500);
  assert.equal(kb.text, 'Bh ');

  // Long press P10 opens Menu; tapping P12 ('Keyboard') returns to type mode
  kb.longPress(KEY_BACK, 2600);
  assert.equal(kb.mode, 'menu');
  kb.tap(11, 2700);
  assert.equal(kb.mode, 'type');

  // Long press P12 inserts newline
  kb.longPress(KEY_SHIFT, 2800);
  assert.ok(kb.displayText().endsWith('\n'));
  kb.clearTimer();
});

test('DirectTwoHandKeyboard types A-Z and switches RST/UVW/XYZ layers', () => {
  const kb = new DirectTwoHandKeyboard();
  kb.tapSpec(RIGHT_PHALANX_SPECS[7]); // H
  kb.tapSpec(RIGHT_PHALANX_SPECS[4]); // E
  kb.tapSpec(LEFT_PHALANX_SPECS[0]);  // L
  kb.tapSpec(LEFT_PHALANX_SPECS[0]);  // L
  kb.tapSpec(LEFT_PHALANX_SPECS[3]);  // O
  kb.tapSpec(RIGHT_PHALANX_SPECS[11]); // Space
  kb.tapSpec(LEFT_PHALANX_SPECS[10]); // UVW toggle
  assert.equal(kb.leftLayer, 'uvw');
  kb.tapSpec(LEFT_PHALANX_SPECS[8]);  // W (ring proximal in UVW layer)
  kb.tapSpec(LEFT_PHALANX_SPECS[11]); // XYZ toggle
  kb.tapSpec(LEFT_PHALANX_SPECS[6]);  // X (ring distal in XYZ layer)
  assert.equal(kb.text, 'HELLO WX');
});

test('computeTypingMetrics computes accurate WPM, TER, and KSPC', () => {
  const m = computeTypingMetrics({
    targetPhrase: 'Hello world',
    typedText: 'Hello world',
    totalKeystrokes: 22,
    backspaces: 1,
    elapsedMs: 12000, // 0.2 minutes -> (11/5)/0.2 = 11 WPM
  });
  assert.equal(m.wpm, 11);
  assert.equal(m.kspc, 2);
  assert.equal(m.accuracy, 100);
  assert.ok(m.ter > 0 && m.ter < 10);
});

test('parseMMPoseKeypoints normalizes pixel coordinates and phraseToT9Sequence produces valid taps', () => {
  const pixelHand = synthesizeHandLandmarks('right', 0, 0).map((p) => [p.x * 1000 + 320, -p.y * 1000 + 240, p.z * 1000]);
  const parsed = parseMMPoseKeypoints(pixelHand);
  assert.ok(parsed !== null && parsed.length === 21);
  assert.ok(Math.abs(parsed[0].x) < 1e-6);

  const seq = phraseToT9Sequence('cab');
  // c = P2 x3 (seg 1), a = P2 x1 (needs waitCommit before a!), b = P2 x2 (needs waitCommit!)
  assert.equal(seq.length, 6);
  assert.equal(seq[2].waitCommit, true);
  assert.equal(seq[3].waitCommit, true);
});

test('all 12 finger buttons stay on the anatomical inner palmar side (180° inverted) and never flip to the dorsal/top side', () => {
  for (const side of ['right', 'left'] as const) {
    // 1. Open hand facing viewer (+Z): right thumb is on +X, left thumb is on -X,
    // and every button sits flush on the inner palmar face (+Z)
    const lm = synthesizeHandLandmarks(side, -1, 0);
    if (side === 'right') {
      assert.ok(lm[4].x > lm[17].x, 'Right hand palm facing +Z must have thumb on +X and pinky on -X');
    } else {
      assert.ok(lm[4].x < lm[17].x, 'Left hand palm facing +Z must have thumb on -X and pinky on +X');
    }

    const knuckleMinY = Math.min(lm[5].y, lm[9].y, lm[13].y, lm[17].y);
    for (let s = 0; s < 12; s++) {
      const pose = phalanxPalmarPose(lm, s, side);
      assert.ok(
        pose.center.y >= knuckleMinY,
        `${side} P${s + 1} must be located on its finger phalanx (y=${pose.center.y.toFixed(4)} >= ${knuckleMinY.toFixed(4)})`,
      );
      assert.ok(
        pose.normal.z > 0.9,
        `${side} P${s + 1} palmar normal must face +Z, got z=${pose.normal.z.toFixed(3)}`,
      );
      assert.ok(
        pose.position.z > pose.center.z,
        `${side} P${s + 1} must sit on the inner palmar side of the finger`,
      );
    }

    // 2. Curled index finger (90° flexion toward palm): button normal faces downward (-Y) into palm,
    // NEVER flipping onto the dorsal/top side (+Y)
    const curled = synthesizeHandLandmarks(side, -1, 0).map((p) => ({ ...p }));
    const base = curled[5];
    curled[6] = { x: base.x, y: base.y + 0.015, z: base.z + 0.032 };
    curled[7] = { x: base.x, y: base.y + 0.015, z: base.z + 0.058 };
    curled[8] = { x: base.x, y: base.y + 0.010, z: base.z + 0.080 };
    const curledDistal = phalanxPalmarPose(curled, 0, side);
    assert.ok(
      curledDistal.normal.y < -0.7,
      `${side} curled index distal button must stay on inner palmar side (-Y); got y=${curledDistal.normal.y.toFixed(3)}`,
    );
    assert.ok(
      curledDistal.position.y < curledDistal.center.y,
      `${side} curled index distal button must stay underneath on the inner side, never on top`,
    );

    // 3. Hand turned around 180° (dorsal view): buttons stay on inner palmar side (-Z), never dorsal (+Z)
    const dorsalView = synthesizeHandLandmarks(side, -1, 0, { pitchDeg: 0, yawDeg: 180, rollDeg: 0 });
    for (let s = 0; s < 12; s++) {
      const pose = phalanxPalmarPose(dorsalView, s, side);
      assert.ok(
        pose.normal.z < -0.9,
        `${side} P${s + 1} in dorsal view must remain on inner palmar side (-Z), got z=${pose.normal.z.toFixed(3)}`,
      );
    }
  }
});

test('cross-hand index-tip tapping triggers a press on target hand even when own thumb is open', () => {
  const engine = new ThumbTypeEngine({ stableFrames: 3, openFrames: 2, cooldownMs: 0 });
  const openRight = synthesizeHandLandmarks('right', -1, 0);
  const p5Pose = phalanxPalmarPose(openRight, 4, 'right'); // P5 = Middle Middle

  // Arm with 2 open frames (no opposite index tip)
  assert.deepEqual(engine.update(openRight, 100, 'right', null), []);
  assert.deepEqual(engine.update(openRight, 130, 'right', null), []);
  assert.equal(engine.armed, true);

  // Opposite left-hand index tip pokes P5 directly while right thumb stays open
  const pokeTip = { ...p5Pose.center };
  assert.deepEqual(engine.update(openRight, 160, 'right', pokeTip), []);
  assert.deepEqual(engine.update(openRight, 190, 'right', pokeTip), []);
  const evs = engine.update(openRight, 220, 'right', pokeTip);
  assert.equal(evs.length, 1);
  assert.equal(evs[0].type, 'press');
  assert.equal(evs[0].seg, 4);

  // Pull opposite index tip away -> releases cleanly
  const relEvs = engine.update(openRight, 260, 'right', null);
  assert.equal(relEvs.length, 1);
  assert.equal(relEvs[0].type, 'release');
});


