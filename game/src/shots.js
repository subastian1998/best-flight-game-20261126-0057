// Sky Courier 3D — screenshot staging: ?shot=start|play|landing
// (with &seed=N) poses a fixed scene instead of running the loop,
// paints it twice and sets window.__shotReady for the screenshot tool.

import * as THREE from 'three';
import { RUNWAY } from './config.js';

/**
 * Pose a scene for a screenshot.
 * @param {string} name 'start' | 'play' | 'landing'.
 * @param {object} game the live game object from main.js.
 * @returns {boolean} whether the shot name was known.
 */
export function stageShot(name, game) {
  const { terrain } = game;
  game.shotCamera = false;
  if (name === 'start') {
    // Plane parked on the runway, camera low at the side, title overlay up.
    game.startMission(0, { keepScreen: true });
    game.plane.pos.set(0, RUNWAY.height + 1.6, 560);
    game.plane.speed = 0;
    game.plane.throttle = 0;
    game.plane.yaw = Math.PI / 2 - 0.3;
    game.plane.pitch = 0;
    game.plane.roll = 0;
    // Fixed side-front framing: the chase rig would trail behind the
    // parked plane, so the shot keeps this camera instead.
    game.shotCamera = true;
    game.camera.position.set(17, RUNWAY.height + 5.5, 528);
    game.camera.up.set(0, 1, 0);
    // Aim slightly above the plane so it sits below the mission buttons.
    game.camera.lookAt(0, RUNWAY.height + 5.5, 560);
    game.hud.setScreen('title');
    return true;
  }
  if (name === 'play') {
    // Mid-flight chase view: parked 48 m behind the first ring at its
    // own altitude, so the glowing ring sits dead-centre ahead.
    game.startMission(0, { keepScreen: true });
    const ring0 = game.mission.rings[0];
    game.plane.pos.set(ring0.x, ring0.y + 3, ring0.z - 48);
    game.plane.speed = 132;
    game.plane.throttle = 0.72;
    game.plane.yaw = Math.PI / 2 + 0.03;
    game.plane.pitch = 0.02;
    game.plane.roll = 0.1;
    game.plane.fuel = 82;
    game.score = 350;
    game.chase.snap(game.plane);
    game.hud.setScreen(null);
    return true;
  }
  if (name === 'landing') {
    // Final approach: gear down, runway lights ahead, all rings flown.
    game.startMission(0, { keepScreen: true });
    game.plane.pos.set(0, RUNWAY.height + 14, 440);
    game.plane.speed = 96;
    game.plane.throttle = 0.34;
    game.plane.yaw = Math.PI / 2;
    game.plane.pitch = -0.05;
    game.plane.roll = 0;
    game.plane.flaps = true;
    game.plane.fuel = 41;
    game.score = 780;
    game.nextRing = game.mission.rings.length;
    game.chase.snap(game.plane);
    game.hud.setScreen(null);
    return true;
  }
  return false;
}
