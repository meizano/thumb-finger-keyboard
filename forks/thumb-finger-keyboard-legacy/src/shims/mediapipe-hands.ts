/**
 * Minimal ESM shim for `@mediapipe/hands`.
 *
 * `@tensorflow-models/hand-pose-detection` statically imports `Hands` from
 * `@mediapipe/hands` even when configured with `runtime: 'tfjs'`, whereas
 * `@mediapipe/hands/hands.js` is a legacy IIFE without an ESM named export.
 * We use `@mediapipe/tasks-vision` for MediaPipe tracking and only use
 * `@tensorflow-models/hand-pose-detection` with `runtime: 'tfjs'`.
 */
export const Hands =
  typeof globalThis !== 'undefined' && 'Hands' in globalThis
    ? (globalThis as unknown as { Hands: unknown }).Hands
    : undefined;

export default { Hands };
