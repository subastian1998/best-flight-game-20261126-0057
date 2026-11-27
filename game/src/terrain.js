// Sky Courier 3D — the low-poly world: a heightfield terrain with vertex
// colours, open sea, a flat runway strip, instanced trees and drifting
// clouds. The terrain height function is the single source of truth for
// both the mesh and the flight collision.

import * as THREE from 'three';
import { COLORS, RUNWAY, WORLD } from './config.js';
import { createRandom, pickRange } from './random.js';

/**
 * Build the terrain for a seed.
 * @param {number} seed the world seed.
 * @returns {{
 *   heightAt: (x: number, z: number) => number,
 *   isWater: (x: number, z: number) => boolean,
 *   group: THREE.Group,
 *   clouds: THREE.Group,
 *   runway: {x: number, zStart: number, zEnd: number, halfWidth: number, height: number}
 * }} the terrain, its meshes and its height queries.
 */
export function createTerrain(seed) {
  const rng = createRandom(seed);
  // Seeded wave phases: broad valleys, rolling hills, small bumps.
  const w1 = { amp: 34, fx: 0.004, fz: 0.003, p: pickRange(rng, 0, Math.PI * 2) };
  const w2 = { amp: 18, fx: 0.011, fz: 0.007, p: pickRange(rng, 0, Math.PI * 2) };
  const w3 = { amp: 8, fx: 0.021, fz: 0.017, p: pickRange(rng, 0, Math.PI * 2) };
  const base = 26;

  /** Raw hill height before the runway flattening. */
  function rawHeight(x, z) {
    return (
      base +
      w1.amp * Math.sin(x * w1.fx + z * w1.fz + w1.p) +
      w2.amp * Math.sin(x * w2.fx - z * w2.fz + w2.p) +
      w3.amp * Math.sin(x * w3.fx + z * w3.fz + w3.p)
    );
  }

  /** Blend factor 0..1: 1 on the runway, fading out over 90 m each side. */
  function runwayBlend(x, z) {
    const edge = 90;
    const dx = Math.max(0, Math.abs(x - RUNWAY.x) - RUNWAY.halfWidth);
    const dz = Math.max(0, Math.max(RUNWAY.zStart - z, z - RUNWAY.zEnd));
    const d = Math.max(dx, dz);
    if (d <= 0) return 1;
    if (d >= edge) return 0;
    const t = 1 - d / edge;
    return t * t * (3 - 2 * t);
  }

  /**
   * Ground height at world (x, z), metres above sea level.
   * @param {number} x world x in metres.
   * @param {number} z world z in metres.
   * @returns {number} ground height.
   */
  function heightAt(x, z) {
    const cx = Math.max(-WORLD.width / 2, Math.min(WORLD.width / 2, x));
    const cz = Math.max(-WORLD.depth / 2, Math.min(WORLD.depth / 2, z));
    const blend = runwayBlend(cx, cz);
    return rawHeight(cx, cz) * (1 - blend) + RUNWAY.height * blend;
  }

  /**
   * True when the ground at (x, z) is open water.
   * @param {number} x world x in metres.
   * @param {number} z world z in metres.
   * @returns {boolean} whether the plane would ditch in the sea there.
   */
  function isWater(x, z) {
    return rawHeight(x, z) < WORLD.seaLevel && runwayBlend(x, z) <= 0;
  }

  const group = new THREE.Group();

  // --- Heightfield: one displaced plane, flat-shaded, vertex-coloured.
  const SEG_X = 110;
  const SEG_Z = 140;
  const geo = new THREE.PlaneGeometry(WORLD.width, WORLD.depth, SEG_X, SEG_Z);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grass = new THREE.Color(COLORS.grass);
  const grassDark = new THREE.Color(COLORS.grassDark);
  const sand = new THREE.Color(COLORS.sand);
  const rock = new THREE.Color(COLORS.rock);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    if (h < 1.5) tmp.copy(sand);
    else if (h > 72) tmp.copy(rock);
    else tmp.copy(grass).lerp(grassDark, ((x * 13.7 + z * 7.1) % 1 + 1) % 1 * 0.5);
    // Slight per-vertex variation so the facets read as low-poly facets.
    const v = 0.92 + (((i * 2654435761) % 100) / 100) * 0.16;
    colors[i * 3] = tmp.r * v;
    colors[i * 3 + 1] = tmp.g * v;
    colors[i * 3 + 2] = tmp.b * v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 }),
  );
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // --- Sea: a translucent plane just above sea level.
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.width * 1.4, WORLD.depth * 1.4),
    new THREE.MeshStandardMaterial({
      color: COLORS.sea, transparent: true, opacity: 0.82, roughness: 0.35, metalness: 0.1,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = WORLD.seaLevel + 0.15;
  sea.receiveShadow = true;
  group.add(sea);

  // --- Runway: dark strip, centre dashes, edge lights, windsock.
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.halfWidth * 2, RUNWAY.zEnd - RUNWAY.zStart),
    new THREE.MeshStandardMaterial({ color: COLORS.runway, roughness: 0.9, metalness: 0 }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(RUNWAY.x, RUNWAY.height + 0.12, (RUNWAY.zStart + RUNWAY.zEnd) / 2);
  strip.receiveShadow = true;
  group.add(strip);
  const dashGeo = new THREE.PlaneGeometry(1.2, 9);
  const dashMat = new THREE.MeshStandardMaterial({ color: COLORS.runwayLine, roughness: 0.8 });
  for (let z = RUNWAY.zStart + 20; z < RUNWAY.zEnd - 10; z += 28) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(RUNWAY.x, RUNWAY.height + 0.18, z);
    group.add(dash);
  }
  // Threshold bars at both ends.
  for (const z of [RUNWAY.zStart + 6, RUNWAY.zEnd - 6]) {
    const bar = new THREE.Mesh(
      new THREE.PlaneGeometry(RUNWAY.halfWidth * 2 - 4, 2),
      dashMat,
    );
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(RUNWAY.x, RUNWAY.height + 0.18, z);
    group.add(bar);
  }
  // Edge lights: small emissive posts, instanced.
  const lightGeo = new THREE.BoxGeometry(0.7, 1.4, 0.7);
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xffcf4d, emissive: 0xff9d00, emissiveIntensity: 1.4, roughness: 0.5,
  });
  const lightSpots = [];
  for (let z = RUNWAY.zStart + 8; z <= RUNWAY.zEnd - 4; z += 32) {
    lightSpots.push([RUNWAY.x - RUNWAY.halfWidth - 2, z]);
    lightSpots.push([RUNWAY.x + RUNWAY.halfWidth + 2, z]);
  }
  const lights = new THREE.InstancedMesh(lightGeo, lightMat, lightSpots.length);
  const m4 = new THREE.Matrix4();
  lightSpots.forEach(([x, z], i) => {
    m4.makeTranslation(x, RUNWAY.height + 0.7, z);
    lights.setMatrixAt(i, m4);
  });
  lights.instanceMatrix.needsUpdate = true;
  group.add(lights);
  // Windsock: pole + orange cone pointing with the wind.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 9, 6),
    new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.7 }),
  );
  pole.position.set(RUNWAY.x + RUNWAY.halfWidth + 6, RUNWAY.height + 4.5, RUNWAY.zStart + 14);
  pole.castShadow = true;
  group.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 4.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xff7a2e, roughness: 0.8 }),
  );
  sock.rotation.z = Math.PI / 2 + 0.35;
  sock.position.set(RUNWAY.x + RUNWAY.halfWidth + 8.4, RUNWAY.height + 8.4, RUNWAY.zStart + 14);
  group.add(sock);

  // --- Trees: instanced trunks + canopies on dry land, clear of the runway.
  const treeSpots = [];
  let guard = 0;
  while (treeSpots.length < 260 && guard < 4000) {
    guard += 1;
    const x = pickRange(rng, -WORLD.width / 2 + 20, WORLD.width / 2 - 20);
    const z = pickRange(rng, -WORLD.depth / 2 + 20, WORLD.depth / 2 - 20);
    const h = heightAt(x, z);
    if (h < 2.5 || h > 68) continue;
    if (Math.abs(x - RUNWAY.x) < RUNWAY.halfWidth + 26 && z > RUNWAY.zStart - 60 && z < RUNWAY.zEnd + 60) continue;
    treeSpots.push({ x, z, h, s: pickRange(rng, 0.7, 1.6) });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 2.6, 5);
  const trunkMat = new THREE.MeshStandardMaterial({ color: COLORS.trunk, flatShading: true, roughness: 1 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const canopyGeo = new THREE.ConeGeometry(2.4, 6.5, 6);
  const canopyMat = new THREE.MeshStandardMaterial({ color: COLORS.canopy, flatShading: true, roughness: 1 });
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeSpots.length);
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  treeSpots.forEach((t, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.x * 0.37 + t.z * 0.11);
    sc.setScalar(t.s);
    m4.compose(new THREE.Vector3(t.x, t.h + 1.3 * t.s, t.z), q, sc);
    trunks.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(t.x, t.h + (2.6 + 3.2) * t.s, t.z), q, sc);
    canopies.setMatrixAt(i, m4);
  });
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  trunks.castShadow = true;
  canopies.castShadow = true;
  group.add(trunks);
  group.add(canopies);

  // --- Clouds: flattened white icosahedrons drifting slowly.
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: COLORS.cloud, flatShading: true, roughness: 1, transparent: true, opacity: 0.92,
  });
  const puffGeo = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 16; i += 1) {
    const cloud = new THREE.Group();
    const puffs = pickRange(rng, 3, 6);
    for (let p = 0; p < puffs; p += 1) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set(pickRange(rng, -14, 14), pickRange(rng, -2, 2), pickRange(rng, -6, 6));
      puff.scale.set(pickRange(rng, 6, 13), pickRange(rng, 2.5, 4.5), pickRange(rng, 5, 9));
      cloud.add(puff);
    }
    cloud.position.set(
      pickRange(rng, -WORLD.width / 2, WORLD.width / 2),
      pickRange(rng, 150, 260),
      pickRange(rng, -WORLD.depth / 2, WORLD.depth / 2),
    );
    cloud.userData.speed = pickRange(rng, 1.5, 4);
    clouds.add(cloud);
  }

  return {
    heightAt,
    isWater,
    group,
    clouds,
    runway: { ...RUNWAY },
  };
}
