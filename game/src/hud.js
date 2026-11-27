// Sky Courier 3D — the HUD: DOM panels over the canvas showing the
// instruments a pilot actually flies by — altitude, speed, heading,
// throttle, fuel, score, rings and the mission — plus an attitude
// indicator, centre messages and the screen overlays.

/** Small helper: set an element's text only when it changed. */
function setText(el, value) {
  if (el && el.textContent !== value) el.textContent = value;
}

/**
 * Bind the HUD elements in the page.
 * @param {Document} doc the page document.
 * @returns {{show: (s: object) => void, message: (t: string, ms?: number) => void, setScreen: (name: string | null) => void, setMissionList: (m: Array<object>, current: number) => void}} the HUD.
 */
export function createHud(doc) {
  const el = (id) => doc.getElementById(id);
  const alt = el('hud-alt');
  const spd = el('hud-spd');
  const hdg = el('hud-hdg');
  const thr = el('hud-thr-fill');
  const thrVal = el('hud-thr-val');
  const fuel = el('hud-fuel-fill');
  const fuelVal = el('hud-fuel-val');
  const score = el('hud-score');
  const rings = el('hud-rings');
  const mission = el('hud-mission');
  const horizon = el('hud-horizon');
  const attitude = el('hud-attitude');
  const msg = el('hud-message');
  const flap = el('hud-flaps');
  const screens = {
    title: el('screen-title'),
    pause: el('screen-pause'),
    over: el('screen-over'),
    done: el('screen-done'),
  };
  let msgTimer = 0;

  /**
   * Refresh every instrument from the live state.
   * @param {object} s {plane, score, ringsDone, ringsTotal, missionName, time} snapshot.
   */
  function show(s) {
    const p = s.plane;
    setText(alt, `${Math.max(0, Math.round(p.pos.y))} m`);
    setText(spd, `${Math.round(p.speed * 3.6)} km/h`);
    const deg = ((THREE_DEG(p.yaw) % 360) + 360) % 360;
    setText(hdg, `${String(Math.round(deg)).padStart(3, '0')}°`);
    if (thr) thr.style.width = `${Math.round(p.throttle * 100)}%`;
    setText(thrVal, `${Math.round(p.throttle * 100)}%`);
    if (fuel) {
      fuel.style.width = `${Math.round(p.fuel)}%`;
      fuel.classList.toggle('low', p.fuel < 25);
    }
    setText(fuelVal, `${Math.round(p.fuel)}`);
    setText(score, String(s.score));
    setText(rings, `${s.ringsDone}/${s.ringsTotal}`);
    setText(mission, s.missionName);
    if (flap) flap.style.visibility = p.flaps ? 'visible' : 'hidden';
    // Attitude indicator: horizon tilts with roll, slides with pitch.
    if (horizon) {
      horizon.style.transform = `rotate(${-THREE_DEG(p.roll)}deg) translateY(${THREE_DEG(p.pitch) * 1.2}px)`;
    }
    if (attitude) attitude.classList.toggle('warn', p.speed > 0 && p.speed < 60);
  }

  /** Convert radians to degrees. */
  function THREE_DEG(rad) {
    return (rad * 180) / Math.PI;
  }

  /**
   * Flash a centre message for a while.
   * @param {string} text the message.
   * @param {number} ms how long to show it.
   */
  function message(text, ms = 2200) {
    if (!msg) return;
    msg.textContent = text;
    msg.classList.add('show');
    window.clearTimeout(msgTimer);
    msgTimer = window.setTimeout(() => msg.classList.remove('show'), ms);
  }

  /**
   * Show one overlay screen, hiding the others (null hides all).
   * @param {string | null} name 'title' | 'pause' | 'over' | 'done' | null.
   */
  function setScreen(name) {
    for (const [key, node] of Object.entries(screens)) {
      if (node) node.classList.toggle('hidden', key !== name);
    }
  }

  /**
   * Fill the mission buttons on the title screen.
   * @param {Array<object>} missions the mission list.
   * @param {number} current index of the selected mission.
   */
  function setMissionList(missions, current) {
    const list = el('mission-list');
    if (!list) return;
    list.innerHTML = '';
    missions.forEach((m, i) => {
      const button = doc.createElement('button');
      button.className = `mission-btn${i === current ? ' selected' : ''}`;
      button.type = 'button';
      button.dataset.mission = String(i);
      button.innerHTML = `<b>${i + 1}. ${m.name}</b><span>${m.brief}</span>`;
      list.appendChild(button);
    });
  }

  return { show, message, setScreen, setMissionList };
}
