// Sky Courier 3D — boot and the one loop: the renderer, dusk sky and sun,
// the world, the plane, the chase camera and the screens (title, play,
// paused, mission complete, sortie over). Input is read every frame and
// the world advances in fixed 1/60 s steps.
//
// ?seed=N fixes the world. ?shot=start|play|landing (with &seed=N)
// stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.

import * as THREE from 'three';
import { COLORS, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createTerrain } from './terrain.js';
import { buildPlaneMesh, createPlane, landingScore, orientPlaneMesh, ringScore, stepPlane } from './plane.js';
import { buildRings, createMissions, updateRings } from './rings.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createChaseCamera } from './camera.js';
import { createHud } from './hud.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
/** Fixed physics step. */
const STEP = 1 / 60;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const hud = createHud(document);
const audio = createAudio();
const input = createInput(window);

// --- Renderer, scene, dusk sky, sun and shadows.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.sky);
scene.fog = new THREE.Fog(COLORS.fog, 260, 1500);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, 4000);
camera.position.set(-30, 40, -760);

const hemi = new THREE.HemisphereLight(COLORS.hemiSky, COLORS.hemiGround, 0.95);
scene.add(hemi);
const sunDir = new THREE.Vector3(0.45, 0.55, 0.7).normalize();
const sun = new THREE.DirectionalLight(COLORS.sun, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -220;
sun.shadow.camera.right = 220;
sun.shadow.camera.top = 220;
sun.shadow.camera.bottom = -220;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 1200;
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.add(sun.target);

// Sun disc + glow, far ahead in the flight direction.
const sunDisc = new THREE.Mesh(
  new THREE.CircleGeometry(55, 32),
  new THREE.MeshBasicMaterial({ color: COLORS.sun, fog: false }),
);
sunDisc.position.set(500, 330, 1600);
sunDisc.lookAt(camera.position);
scene.add(sunDisc);
const glowCanvas = document.createElement('canvas');
glowCanvas.width = 128;
glowCanvas.height = 128;
const glowCtx = glowCanvas.getContext('2d');
const gradient = glowCtx.createRadialGradient(64, 64, 4, 64, 64, 64);
gradient.addColorStop(0, 'rgba(255, 217, 138, 0.55)');
gradient.addColorStop(1, 'rgba(255, 217, 138, 0)');
glowCtx.fillStyle = gradient;
glowCtx.fillRect(0, 0, 128, 128);
const glowTex = new THREE.CanvasTexture(glowCanvas);
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, fog: false, depthWrite: false }));
glow.scale.set(420, 420, 1);
glow.position.copy(sunDisc.position);
scene.add(glow);

// --- World, plane, rings, camera rig.
const terrain = createTerrain(seed);
scene.add(terrain.group);
scene.add(terrain.clouds);

const planeParts = buildPlaneMesh();
scene.add(planeParts.group);
const chase = createChaseCamera(camera);
const missions = createMissions(seed, terrain);

/** Mutable game state shared by the loop, the screens and the shots. */
const game = {
  terrain,
  camera,
  chase,
  hud,
  plane: null,
  mission: missions[0],
  missionIndex: 0,
  ringsMesh: null,
  ringsGroup: null,
  nextRing: 0,
  score: 0,
  best: 0,
  time: 0,
  screen: 'title',
  muted: false,
  /** True while a staged shot holds a fixed camera (title screenshot). */
  shotCamera: false,
  startMission,
};

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem('skycourier-best') ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem('skycourier-best', String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts one visit.
  }
}

game.best = readBest();

/**
 * Begin a mission: fresh plane, fresh rings, camera snapped behind it.
 * @param {number} index mission index.
 * @param {object} opts {keepScreen} — keep the current overlay (shots).
 */
function startMission(index, opts = {}) {
  const mission = missions[index];
  game.missionIndex = index;
  game.mission = mission;
  game.nextRing = 0;
  game.score = 0;
  game.time = 0;
  if (game.ringsGroup) {
    scene.remove(game.ringsGroup);
    game.ringsMesh.geometry.dispose();
    game.ringsMesh.material.dispose();
  }
  const built = buildRings(mission.rings);
  game.ringsGroup = built.group;
  game.ringsMesh = built.mesh;
  scene.add(game.ringsGroup);
  const startY = terrain.heightAt(0, -700) + 26;
  // Heading +z (yaw PI/2): forward is (cos yaw, ..., sin yaw), so PI/2
  // flies straight down the valley toward the runway.
  game.plane = createPlane(new THREE.Vector3(0, startY, -700), Math.PI / 2, mission.fuel);
  orientPlaneMesh(planeParts.group, game.plane);
  chase.snap(game.plane);
  game.screen = 'play';
  if (!opts.keepScreen) hud.setScreen(null);
  hud.message(`${mission.name} — ${mission.brief}`, 3400);
  announce(`${mission.name}. Fly the rings, then land on the runway.`);
}

/** Screen-reader announcements for screen changes. */
function announce(message) {
  status.textContent = message;
}

/** Show the sortie-over screen with a reason and the score. */
function endSortie(title, detail) {
  game.screen = 'over';
  if (game.score > game.best) {
    game.best = game.score;
    saveBest(game.best);
  }
  const titleEl = document.getElementById('over-title');
  const detailEl = document.getElementById('over-detail');
  const scoreEl = document.getElementById('over-score');
  if (titleEl) titleEl.textContent = title;
  if (detailEl) detailEl.textContent = detail;
  if (scoreEl) scoreEl.textContent = `Score ${game.score} · Best ${game.best}`;
  hud.setScreen('over');
  announce(`${title}. Score ${game.score}.`);
}

/** Show the mission-complete screen with the landing breakdown. */
function endMissionComplete() {
  game.screen = 'done';
  if (game.score > game.best) {
    game.best = game.score;
    saveBest(game.best);
  }
  const titleEl = document.getElementById('done-title');
  const detailEl = document.getElementById('done-detail');
  const scoreEl = document.getElementById('done-score');
  const quality = game.plane.landingQuality === 'butter' ? 'Butter landing!' : 'Down safe.';
  if (titleEl) titleEl.textContent = `${game.mission.name} complete`;
  if (detailEl) detailEl.textContent = `${quality} All ${game.mission.rings.length} rings flown, fuel ${Math.round(game.plane.fuel)} left.`;
  if (scoreEl) scoreEl.textContent = `Score ${game.score} · Best ${game.best}`;
  hud.setScreen('done');
  announce(`${game.mission.name} complete. Score ${game.score}.`);
}

/** Handle one physics step's events: rings, landings, crashes. */
function handleEvents(events) {
  for (const event of events) {
    if (event === 'ring') {
      const points = ringScore(game.plane);
      game.score += points;
      audio.chime();
      hud.message(`Ring! +${points}  (${game.nextRing}/${game.mission.rings.length})`);
    } else if (event === 'landed') {
      const points = landingScore(game.plane);
      game.score += points;
      audio.thud(false);
      chase.shake(0.35);
      if (game.nextRing >= game.mission.rings.length) endMissionComplete();
      else endSortie('Landed early', `You landed with ${game.mission.rings.length - game.nextRing} ring(s) still to fly. +${points} for the landing.`);
    } else if (event === 'crashed') {
      audio.thud(true);
      chase.shake(1.4);
      endSortie('Crashed', 'The courier is a wreck. Watch the sink rate and the speed on approach.');
    } else if (event === 'ditched') {
      audio.thud(true);
      chase.shake(1.2);
      endSortie('Ditched in the sea', 'The sea is not a runway. Keep some altitude over the water.');
    } else if (event === 'rough') {
      audio.thud(false);
      chase.shake(0.8);
      hud.message('Rough field landing! Damage +22');
    } else if (event === 'fuel-empty') {
      hud.message('Fuel empty — you are gliding now', 3000);
    }
  }
}

function stepWorld(dt) {
  const controls = {
    pitchUp: input.held.pitchUp,
    pitchDown: input.held.pitchDown,
    rollLeft: input.held.rollLeft,
    rollRight: input.held.rollRight,
    throttleUp: input.held.throttleUp,
    throttleDown: input.held.throttleDown,
    brake: input.held.brake,
  };
  if (input.held.flaps && !stepWorld.flapLatch) {
    game.plane.flaps = !game.plane.flaps;
    hud.message(game.plane.flaps ? 'Flaps down — more lift, more drag' : 'Flaps up');
    stepWorld.flapLatch = true;
  }
  if (!input.held.flaps) stepWorld.flapLatch = false;
  const ctx = {
    terrain,
    wind: game.mission.wind,
    rings: game.mission.rings,
    nextRing: game.nextRing,
  };
  const events = stepPlane(game.plane, controls, dt, ctx);
  game.nextRing = ctx.nextRing;
  handleEvents(events);
  game.time += dt;
}

function renderFrame(frameDt) {
  // Sun shadow follows the plane so the shadow frustum stays useful.
  sun.position.copy(game.plane.pos).addScaledVector(sunDir, 380);
  sun.target.position.copy(game.plane.pos);
  sun.target.updateMatrixWorld();
  // Clouds drift with the wind.
  for (const cloud of terrain.clouds.children) {
    cloud.position.x += cloud.userData.speed * 0.016;
    if (cloud.position.x > WORLD.width / 2 + 60) cloud.position.x = -WORLD.width / 2 - 60;
  }
  if (game.ringsMesh) updateRings(game.ringsMesh, game.mission.rings, game.nextRing, game.time);
  orientPlaneMesh(planeParts.group, game.plane);
  planeParts.prop.rotation.x = game.plane.prop;
  // The chase camera smooths in real frame time, not fixed steps: at a
  // slow frame rate a fixed 1/60 s would leave it far behind the plane.
  if (!game.shotCamera) chase.update(game.plane, frameDt);
  audio.setEngine(game.plane.throttle, game.plane.speed);
  hud.show({
    plane: game.plane,
    score: game.score,
    ringsDone: game.nextRing,
    ringsTotal: game.mission.rings.length,
    missionName: game.mission.name,
    time: game.time,
  });
  renderer.render(scene, camera);
}

function runShot(name) {
  hud.setMissionList(missions, 0);
  const ok = stageShot(name, game);
  if (!ok) {
    document.body.insertAdjacentHTML('beforeend', '<p style="color:#fff">Unknown shot.</p>');
    return;
  }
  // The mission-brief banner would sit across the shot; hide it.
  const msg = document.getElementById('hud-message');
  if (msg) msg.classList.remove('show');
  let painted = 0;
  function paint() {
    renderFrame(1 / 30);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  hud.setMissionList(missions, 0);
  hud.setScreen('title');
  announce('Sky Courier. Pick a mission and fly the rings, then land.');
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    accumulator += frameDt;
    last = now;

    const actions = input.takeActions();
    if (actions.mute) {
      game.muted = !game.muted;
      audio.setMuted(game.muted);
      hud.message(game.muted ? 'Sound off' : 'Sound on');
    }
    if (game.screen === 'title') {
      if (actions.mission >= 0) {
        audio.unlock();
        startMission(actions.mission);
      } else if (actions.confirm) {
        audio.unlock();
        startMission(game.missionIndex);
      }
    } else if (game.screen === 'play') {
      if (actions.pause) {
        game.screen = 'pause';
        hud.setScreen('pause');
        announce('Paused.');
      }
    } else if (game.screen === 'pause') {
      if (actions.pause || actions.confirm) {
        game.screen = 'play';
        hud.setScreen(null);
        announce('Flying.');
      } else if (actions.restart) {
        startMission(game.missionIndex);
      }
    } else if (game.screen === 'over') {
      if (actions.restart || actions.confirm) startMission(game.missionIndex);
    } else if (game.screen === 'done') {
      if (actions.confirm || actions.restart) {
        const next = (game.missionIndex + 1) % missions.length;
        startMission(next);
      }
    }

    if (game.screen === 'play') {
      while (accumulator >= STEP && game.screen === 'play') {
        stepWorld(STEP);
        accumulator -= STEP;
      }
      if (game.screen !== 'play') accumulator = 0;
    } else {
      accumulator = 0;
      // On the title screen the plane sits parked and the camera rests.
      if (game.screen === 'title' && game.plane) {
        game.plane.prop += 0.016;
      }
    }
    if (game.plane) renderFrame(frameDt);
  }

  // Leaving the tab pauses a running game.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.screen === 'play') {
      game.screen = 'pause';
      hud.setScreen('pause');
    }
  });

  // Mission buttons and overlays are clickable with the mouse.
  document.getElementById('mission-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-mission]');
    if (!button) return;
    audio.unlock();
    startMission(Number(button.dataset.mission));
  });
  const againBtn = document.getElementById('btn-again');
  if (againBtn) againBtn.addEventListener('click', () => {
    audio.unlock();
    startMission(game.missionIndex);
  });
  const nextBtn = document.getElementById('btn-next');
  if (nextBtn) nextBtn.addEventListener('click', () => {
    audio.unlock();
    startMission((game.missionIndex + 1) % missions.length);
  });
  const resumeBtn = document.getElementById('btn-resume');
  if (resumeBtn) resumeBtn.addEventListener('click', () => {
    game.screen = 'play';
    hud.setScreen(null);
  });
  const titleBtn = document.getElementById('btn-title');
  if (titleBtn) titleBtn.addEventListener('click', () => {
    game.screen = 'title';
    hud.setScreen('title');
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // A parked plane on the runway behind the title screen.
  startMission(0, { keepScreen: true });
  game.plane.pos.set(0, 8 + 1.6, 560);
  game.plane.speed = 0;
  game.plane.throttle = 0;
  game.screen = 'title';
  hud.setScreen('title');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
