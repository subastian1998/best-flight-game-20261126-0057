// Sky Courier 3D — the courier plane: a low-poly aircraft built from
// primitives, plus the hand-tuned arcade flight model (throttle, pitch,
// banked turns, lift, stall, fuel, damage and the landing verdict).
// The mesh faces local +x; orientation is applied as a basis matrix
// (forward, up, right) so the nose always points where it flies.

import * as THREE from 'three';
import { COLORS, FUEL, LANDING, PHYSICS, RUNWAY, SCORE } from './config.js';

/** Touch radius of the plane against the ground, in metres. */
const PLANE_RADIUS = 1.6;
/** Ring pickup radius, in metres. */
const RING_RADIUS = 11;

/**
 * Build the low-poly courier plane mesh (nose toward local +x).
 * @returns {{group: THREE.Group, prop: THREE.Group}} the plane and its propeller.
 */
export function buildPlaneMesh() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: COLORS.planeBody, flatShading: true, roughness: 0.6 });
  const wingMat = new THREE.MeshStandardMaterial({ color: COLORS.planeWing, flatShading: true, roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: COLORS.planeGlass, flatShading: true, roughness: 0.25, metalness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c2f36, flatShading: true, roughness: 0.8 });

  // Fuselage: tapered cylinder along x, nose cone, tail cone.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 4.6, 8), bodyMat);
  fuselage.rotation.z = Math.PI / 2;
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 8), bodyMat);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 3.1;
  group.add(nose);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.8, 8), bodyMat);
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -3.2;
  group.add(tail);

  // Cockpit glass: a flattened half-sphere on top, just behind the nose.
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
  cockpit.scale.set(1.5, 0.75, 0.9);
  cockpit.position.set(1.1, 0.55, 0);
  group.add(cockpit);

  // Main wings: one wide flat box through the fuselage, slightly swept.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 7.6), wingMat);
  wing.position.set(0.3, -0.15, 0);
  group.add(wing);
  // Wing tip stripes so the bank reads from behind.
  for (const z of [-3.7, 3.7]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.18, 0.5), bodyMat);
    tip.position.set(0.3, -0.15, z);
    group.add(tip);
  }
  // Tailplane + fin.
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.13, 3.0), wingMat);
  tailplane.position.set(-3.6, 0.15, 0);
  group.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.14), bodyMat);
  fin.position.set(-3.6, 0.75, 0);
  group.add(fin);

  // Landing gear: two small wheels, visible on approach.
  for (const z of [-1.1, 1.1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6), darkMat);
    leg.position.set(0.9, -0.95, z);
    group.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10), darkMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0.9, -1.4, z);
    group.add(wheel);
  }

  // Propeller: two crossed blades on a hub at the nose, spinning around x.
  const prop = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 8), darkMat);
  hub.rotation.z = -Math.PI / 2;
  prop.add(hub);
  for (let i = 0; i < 2; i += 1) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.4, 0.42), darkMat);
    blade.rotation.x = (i * Math.PI) / 2;
    prop.add(blade);
  }
  prop.position.x = 4.05;
  group.add(prop);

  // Navigation lights: red left, green right, white tail.
  const navGeo = new THREE.SphereGeometry(0.14, 6, 6);
  const navLeft = new THREE.Mesh(navGeo, new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff0000, emissiveIntensity: 2 }));
  navLeft.position.set(0.3, -0.1, -3.85);
  group.add(navLeft);
  const navRight = new THREE.Mesh(navGeo, new THREE.MeshStandardMaterial({ color: 0x2aff66, emissive: 0x00ff44, emissiveIntensity: 2 }));
  navRight.position.set(0.3, -0.1, 3.85);
  group.add(navRight);

  group.traverse((child) => {
    if (child.isMesh) child.castShadow = true;
  });
  return { group, prop };
}

/**
 * A fresh plane at the start of a mission.
 * @param {THREE.Vector3} startPos take-off position.
 * @param {number} startYaw take-off heading, radians (0 = +x).
 * @param {number} fuel starting fuel, 0..100.
 * @returns {object} the plane state.
 */
export function createPlane(startPos, startYaw, fuel) {
  return {
    pos: startPos.clone(),
    /** Heading, radians; 0 flies +x, positive turns toward +z (right). */
    yaw: startYaw,
    /** Nose angle, radians; positive climbs. */
    pitch: 0,
    /** Bank angle, radians; positive banks right. */
    roll: 0,
    /** Airspeed along the nose, m/s. */
    speed: 60,
    /** Throttle lever, 0..1. */
    throttle: 0.55,
    /** Fuel left, 0..100. */
    fuel,
    /** Damage taken, 0..100. 100 is a wreck. */
    damage: 0,
    /** Flaps out (more lift at low speed, more drag). */
    flaps: false,
    /** Propeller spin phase. */
    prop: 0,
    /** Seconds since the last ring pickup (drives the flash). */
    ringFlash: 0,
    /** True once the plane has touched down or crashed. */
    down: false,
    /** 'landed' | 'crashed' | 'ditched' | null, once down. */
    outcome: null,
    /** Landing quality: 'butter' | 'firm' | null. */
    landingQuality: null,
    /** Sink rate at the last ground contact, m/s. */
    lastSink: 0,
  };
}

/**
 * Forward unit vector from yaw and pitch.
 * @param {number} yaw heading in radians.
 * @param {number} pitch nose angle in radians.
 * @param {THREE.Vector3} out vector to write into.
 * @returns {THREE.Vector3} the forward vector.
 */
export function forwardVector(yaw, pitch, out) {
  const cp = Math.cos(pitch);
  out.set(cp * Math.cos(yaw), Math.sin(pitch), cp * Math.sin(yaw));
  return out;
}

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _basis = new THREE.Matrix4();

/**
 * Point the plane mesh at its current yaw/pitch/roll.
 * @param {THREE.Group} mesh the plane group.
 * @param {object} plane the plane state.
 */
export function orientPlaneMesh(mesh, plane) {
  forwardVector(plane.yaw, plane.pitch, _forward);
  _right.crossVectors(_forward, _worldUp).normalize();
  _up.crossVectors(_right, _forward).normalize();
  // Roll around the forward axis: rotate right/up by the bank angle.
  const cr = Math.cos(plane.roll);
  const sr = Math.sin(plane.roll);
  const r2 = new THREE.Vector3().copy(_right).multiplyScalar(cr).addScaledVector(_up, sr);
  const u2 = new THREE.Vector3().copy(_up).multiplyScalar(cr).addScaledVector(_right, -sr);
  _basis.makeBasis(_forward, u2, r2);
  mesh.quaternion.setFromRotationMatrix(_basis);
  mesh.position.copy(plane.pos);
}

/**
 * Advance the plane one physics step.
 * @param {object} plane the plane state (mutated).
 * @param {object} controls {pitchUp, pitchDown, rollLeft, rollRight, throttleUp, throttleDown, brake} booleans.
 * @param {number} dt step length in seconds.
 * @param {object} world {terrain, wind: THREE.Vector3, rings, nextRing} mission context.
 * @returns {Array<string>} events this step: 'ring', 'landed', 'crashed', 'ditched', 'fuel-empty', 'rough'.
 */
export function stepPlane(plane, controls, dt, world) {
  const events = [];
  if (plane.down) return events;

  // --- Throttle lever.
  if (controls.throttleUp) plane.throttle = Math.min(1, plane.throttle + dt * 0.9);
  if (controls.throttleDown) plane.throttle = Math.max(0, plane.throttle - dt * 0.9);

  // --- Pitch: nose follows the keys, authority fading at low speed.
  const authority = Math.min(1, plane.speed / 60);
  if (controls.pitchUp) plane.pitch = Math.min(PHYSICS.maxPitch, plane.pitch + PHYSICS.pitchRate * authority * dt);
  if (controls.pitchDown) plane.pitch = Math.max(-PHYSICS.maxPitch, plane.pitch - PHYSICS.pitchRate * authority * dt);
  if (!controls.pitchUp && !controls.pitchDown) plane.pitch *= Math.max(0, 1 - dt * 0.9);

  // --- Roll: bank into the turn, ease back to level when centred.
  if (controls.rollRight) plane.roll = Math.min(PHYSICS.maxRoll, plane.roll + PHYSICS.rollRate * dt);
  if (controls.rollLeft) plane.roll = Math.max(-PHYSICS.maxRoll, plane.roll - PHYSICS.rollRate * dt);
  if (!controls.rollLeft && !controls.rollRight) plane.roll *= Math.max(0, 1 - dt * 1.4);

  // --- Turn: a banked plane turns toward the low wing.
  plane.yaw += plane.roll * PHYSICS.turnRate * Math.min(1, plane.speed / 100) * dt;

  // --- Speed: thrust along the nose, drag against it, brake adds drag.
  const stall = plane.flaps ? PHYSICS.flapStall : PHYSICS.stallSpeed;
  const drag = PHYSICS.drag + (plane.flaps ? PHYSICS.flapDrag : 0) + (controls.brake ? PHYSICS.brakeDrag : 0);
  const accel = plane.throttle * PHYSICS.thrust - drag * plane.speed * plane.speed;
  plane.speed = Math.max(0, plane.speed + accel * dt);

  // --- Motion: fly along the nose, sink when stalled, drift with the wind.
  forwardVector(plane.yaw, plane.pitch, _forward);
  plane.pos.addScaledVector(_forward, plane.speed * dt);
  const sink = plane.speed < stall ? (stall - plane.speed) * 0.55 : 0;
  plane.pos.y -= sink * dt;
  plane.pos.addScaledVector(world.wind, dt);
  plane.prop += dt * (4 + plane.speed * 0.35);
  plane.ringFlash = Math.max(0, plane.ringFlash - dt);

  // --- Fuel: throttle burns it; empty tanks mean a glider.
  plane.fuel = Math.max(0, plane.fuel - (FUEL.idleBurn + plane.throttle * FUEL.throttleBurn) * dt);
  if (plane.fuel <= 0 && plane.throttle > 0) {
    plane.throttle = 0;
    events.push('fuel-empty');
  }

  // --- Rings: fly through the next glowing ring to score.
  const ring = world.rings[world.nextRing];
  if (ring) {
    const dx = plane.pos.x - ring.x;
    const dy = plane.pos.y - ring.y;
    const dz = plane.pos.z - ring.z;
    if (dx * dx + dy * dy + dz * dz < RING_RADIUS * RING_RADIUS) {
      world.nextRing += 1;
      plane.ringFlash = 0.6;
      plane.fuel = Math.min(100, plane.fuel + FUEL.ringBonus);
      events.push('ring');
    }
  }

  // --- Ground: runway landing, rough field landing, crash, or ditching.
  const ground = world.terrain.heightAt(plane.pos.x, plane.pos.z);
  if (plane.pos.y - PLANE_RADIUS <= ground) {
    plane.pos.y = ground + PLANE_RADIUS;
    const sinkSpeed = Math.abs(plane.speed * Math.sin(plane.pitch)) + sink;
    plane.lastSink = sinkSpeed;
    const onRunway =
      Math.abs(plane.pos.x - RUNWAY.x) <= RUNWAY.halfWidth &&
      plane.pos.z >= RUNWAY.zStart &&
      plane.pos.z <= RUNWAY.zEnd;
    const steep = Math.abs(plane.pitch) > LANDING.maxPitch;
    if (world.terrain.isWater(plane.pos.x, plane.pos.z)) {
      plane.down = true;
      plane.outcome = 'ditched';
      plane.damage = 100;
      events.push('ditched');
    } else if (onRunway && sinkSpeed <= LANDING.maxSink && !steep && plane.speed <= LANDING.maxSpeed) {
      plane.down = true;
      plane.outcome = 'landed';
      plane.landingQuality = sinkSpeed <= LANDING.smoothSink ? 'butter' : 'firm';
      events.push('landed');
    } else if (sinkSpeed <= 3 && !steep) {
      // A gentle touch on grass: bounce, take damage, keep rolling.
      plane.damage = Math.min(100, plane.damage + 22);
      plane.speed *= 0.45;
      plane.pos.y = ground + PLANE_RADIUS + 4;
      events.push('rough');
      if (plane.damage >= 100) {
        plane.down = true;
        plane.outcome = 'crashed';
        events.push('crashed');
      }
    } else {
      plane.down = true;
      plane.outcome = 'crashed';
      plane.damage = 100;
      events.push('crashed');
    }
  }

  // Flying past the far edge of the world ends the sortie the hard way.
  if (plane.pos.z > RUNWAY.zEnd + 260 || Math.abs(plane.pos.x) > 720) {
    plane.down = true;
    plane.outcome = 'crashed';
    plane.damage = 100;
    events.push('crashed');
  }
  return events;
}

/**
 * Score for a ring pickup at the current speed.
 * @param {object} plane the plane state.
 * @returns {number} points earned.
 */
export function ringScore(plane) {
  return SCORE.ring + Math.round(plane.speed * SCORE.ringSpeedBonus);
}

/**
 * Score for a landing, from its quality and fuel left.
 * @param {object} plane the plane state.
 * @returns {number} points earned.
 */
export function landingScore(plane) {
  let points = SCORE.landing + Math.round(plane.fuel * SCORE.fuelLeftPerUnit);
  if (plane.landingQuality === 'butter') points += SCORE.smoothLanding;
  return points;
}
