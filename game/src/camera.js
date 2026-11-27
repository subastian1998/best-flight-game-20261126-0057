// Sky Courier 3D — the chase camera: it trails behind and above the
// plane, its position and look-at smoothed independently so it never
// fights the pilot, with a touch of roll and a decaying shake for
// rough landings and crashes.

import * as THREE from 'three';
import { forwardVector } from './plane.js';

/**
 * Create the chase camera rig.
 * @param {THREE.PerspectiveCamera} camera the camera to drive.
 * @returns {{update: (p: object, dt: number) => void, snap: (p: object) => void, shake: (amount: number) => void}} the rig.
 */
export function createChaseCamera(camera) {
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let shakeAmount = 0;
  let first = true;

  /**
   * Ease the camera behind the plane and look ahead of it.
   * @param {object} plane the plane state (pos, yaw, pitch, roll, speed).
   * @param {number} dt step length in seconds.
   */
  function update(plane, dt) {
    forwardVector(plane.yaw, plane.pitch, forward);
    // Sit behind and above: a little further back at speed so the view opens up.
    const back = 11 + Math.min(5, plane.speed * 0.02);
    desiredPos.copy(plane.pos).addScaledVector(forward, -back);
    desiredPos.y += 4.2;
    desiredLook.copy(plane.pos).addScaledVector(forward, 34);
    desiredLook.y += 1.5;

    if (first) {
      targetPos.copy(desiredPos);
      targetLook.copy(desiredLook);
      first = false;
    }
    // Position and look-at smooth at different rates: the look leads,
    // the position trails, so turns feel steady instead of whipping.
    const posRate = 1 - Math.exp(-dt * 4.2);
    const lookRate = 1 - Math.exp(-dt * 6.5);
    targetPos.lerp(desiredPos, posRate);
    targetLook.lerp(desiredLook, lookRate);

    camera.position.copy(targetPos);
    // The camera stays upright: only a whisper of the plane's bank is
    // felt through the look target, never through the camera roll.
    camera.up.set(0, 1, 0);
    camera.lookAt(targetLook);

    if (shakeAmount > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shakeAmount;
      camera.position.y += (Math.random() - 0.5) * shakeAmount;
      shakeAmount *= Math.exp(-dt * 3.5);
    }
  }

  /**
   * Jump the camera to the plane at once (mission start, shot staging).
   * @param {object} plane the plane state.
   */
  function snap(plane) {
    first = true;
    update(plane, 1);
  }

  /**
   * Add a shake impulse (rough landing, crash).
   * @param {number} amount shake strength in metres.
   */
  function shake(amount) {
    shakeAmount = Math.max(shakeAmount, amount);
  }

  return { update, snap, shake };
}
