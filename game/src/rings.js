// Sky Courier 3D — the missions: three sorties with different goals,
// each a chain of glowing rings to fly through and then a landing on the
// runway. Rings are one InstancedMesh of toruses; the next ring pulses
// so the pilot always knows where to go.

import * as THREE from 'three';
import { COLORS } from './config.js';
import { createRandom, pickRange } from './random.js';

/** Ring tube radius in metres (the hole the plane flies through). */
export const RING_HOLE = 9;

/**
 * The three missions. Each names its rings, fuel and wind.
 * @param {number} seed the world seed.
 * @param {object} terrain the terrain (for ground heights).
 * @returns {Array<object>} the mission list.
 */
export function createMissions(seed, terrain) {
  const rng = createRandom(seed * 7 + 11);
  /** A ring floating above the ground at (x, z). */
  function ringAt(x, z, lift) {
    return { x, y: terrain.heightAt(x, z) + lift, z };
  }
  return [
    {
      id: 0,
      name: 'Ring Run',
      brief: 'Fly through 6 rings over the valley, then land on the runway.',
      fuel: 100,
      wind: new THREE.Vector3(0, 0, 0),
      rings: [
        ringAt(-40, -560, 55),
        ringAt(90, -380, 75),
        ringAt(-90, -200, 60),
        ringAt(70, -20, 85),
        ringAt(-60, 160, 65),
        ringAt(20, 330, 80),
      ],
    },
    {
      id: 1,
      name: 'Island Hop',
      brief: 'Seven rings out over the sea islands — mind the wind and the fuel.',
      fuel: 95,
      wind: new THREE.Vector3(2.5, 0, 1.5),
      rings: [
        ringAt(-160, -520, 70),
        ringAt(180, -360, 60),
        ringAt(-220, -180, 85),
        ringAt(200, 0, 55),
        ringAt(-180, 170, 80),
        ringAt(150, 300, 65),
        ringAt(-40, 420, 75),
      ],
    },
    {
      id: 2,
      name: 'Dusk Delivery',
      brief: 'Eight tight rings at low altitude, then a dusk landing. No room for error.',
      fuel: 90,
      wind: new THREE.Vector3(-2, 0, 2.5),
      rings: [
        ringAt(60, -600, 45),
        ringAt(-120, -450, 60),
        ringAt(140, -300, 50),
        ringAt(-100, -140, 70),
        ringAt(120, 20, 48),
        ringAt(-140, 150, 65),
        ringAt(80, 270, 52),
        ringAt(-20, 390, 68),
      ],
    },
  ];
}

/**
 * Build the ring meshes for a mission: one InstancedMesh, each torus
 * facing the direction of travel so the hole points at the pilot.
 * @param {Array<{x: number, y: number, z: number}>} rings the ring positions.
 * @returns {{group: THREE.Group, mesh: THREE.InstancedMesh}} the ring visuals.
 */
export function buildRings(rings) {
  const group = new THREE.Group();
  const geo = new THREE.TorusGeometry(RING_HOLE, 0.8, 10, 28);
  const mat = new THREE.MeshStandardMaterial({
    color: COLORS.ring, emissive: COLORS.ringEmissive, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.4,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, rings.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const dir = new THREE.Vector3();
  rings.forEach((ring, i) => {
    const next = rings[i + 1] ?? { x: ring.x, y: ring.y, z: ring.z + 100 };
    dir.set(next.x - ring.x, next.y - ring.y, next.z - ring.z).normalize();
    q.setFromUnitVectors(zAxis, dir);
    m4.compose(new THREE.Vector3(ring.x, ring.y, ring.z), q, new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
  return { group, mesh };
}

/**
 * Pulse the next ring and dim the ones already flown through.
 * @param {THREE.InstancedMesh} mesh the ring instanced mesh.
 * @param {Array<{x: number, y: number, z: number}>} rings the ring positions.
 * @param {number} nextRing index of the next ring to collect.
 * @param {number} time seconds since the mission started.
 */
export function updateRings(mesh, rings, nextRing, time) {
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const dir = new THREE.Vector3();
  rings.forEach((ring, i) => {
    const next = rings[i + 1] ?? { x: ring.x, y: ring.y, z: ring.z + 100 };
    dir.set(next.x - ring.x, next.y - ring.y, next.z - ring.z).normalize();
    q.setFromUnitVectors(zAxis, dir);
    let scale = 1;
    if (i < nextRing) scale = 0.001;
    else if (i === nextRing) scale = 1 + 0.09 * Math.sin(time * 5);
    m4.compose(new THREE.Vector3(ring.x, ring.y, ring.z), q, new THREE.Vector3(scale, scale, scale));
    mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
}
