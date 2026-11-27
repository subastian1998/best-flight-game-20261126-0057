// Sky Courier 3D — keyboard input: held keys for the flight controls,
// plus one-shot actions (pause, confirm, flaps, mute, restart).

/** Key codes for the flight controls. */
const KEYMAP = {
  pitchUp: ['ArrowUp', 'KeyI'],
  pitchDown: ['ArrowDown', 'KeyK'],
  rollLeft: ['ArrowLeft', 'KeyJ'],
  rollRight: ['ArrowRight', 'KeyL'],
  throttleUp: ['KeyW'],
  throttleDown: ['KeyS'],
  brake: ['Space'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter', 'Space'],
  flaps: ['KeyF'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  mission1: ['Digit1'],
  mission2: ['Digit2'],
  mission3: ['Digit3'],
};

/**
 * Create the input state and attach the listeners.
 * @param {HTMLElement} target element to listen on (usually window).
 * @returns {{held: object, takeActions: () => number, dispose: () => void}} the input.
 */
export function createInput(target) {
  const held = {};
  for (const name of Object.keys(KEYMAP)) held[name] = false;
  const pressed = new Set();

  function onKeyDown(event) {
    if (event.repeat) return;
    for (const [name, codes] of Object.entries(KEYMAP)) {
      if (codes.includes(event.code)) {
        held[name] = true;
        pressed.add(name);
        if (name === 'brake' || name === 'confirm' || name === 'pause') event.preventDefault();
      }
    }
    // Arrow keys and space scroll the page; the game owns them.
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  }

  function onKeyUp(event) {
    for (const [name, codes] of Object.entries(KEYMAP)) {
      if (codes.includes(event.code)) held[name] = false;
    }
  }

  function onBlur() {
    for (const name of Object.keys(held)) held[name] = false;
  }

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  /**
   * Read and clear the one-shot actions pressed since the last call.
   * @returns {object} {pause, confirm, flaps, mute, restart, mission} flags.
   */
  function takeActions() {
    const actions = {
      pause: pressed.has('pause'),
      confirm: pressed.has('confirm'),
      flaps: pressed.has('flaps'),
      mute: pressed.has('mute'),
      restart: pressed.has('restart'),
      mission: pressed.has('mission1') ? 0 : pressed.has('mission2') ? 1 : pressed.has('mission3') ? 2 : -1,
    };
    pressed.clear();
    return actions;
  }

  function dispose() {
    target.removeEventListener('keydown', onKeyDown);
    target.removeEventListener('keyup', onKeyUp);
    target.removeEventListener('blur', onBlur);
  }

  return { held, takeActions, dispose };
}
