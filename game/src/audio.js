// Sky Courier 3D — synthesised sound only: an engine hum that follows
// the throttle, a two-note chime for each ring, a low thud for a rough
// landing and a crash, plus wind that rises with speed. No audio files.

/**
 * Create the sound engine. Nothing plays until unlock() runs from a user
 * gesture, so the page never surprises a browser's autoplay policy.
 * @returns {{unlock: () => void, setEngine: (t: number, s: number) => void, chime: () => void, thud: (hard: boolean) => void, setMuted: (m: boolean) => void, muted: boolean}} the sound engine.
 */
export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let windGain = null;
  let muted = false;

  /** Build the graph on the first user gesture. */
  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);

      // Engine: two detuned saws through a low-pass filter.
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 62;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'sawtooth';
      engineOsc2.frequency.value = 93;
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.5;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(osc2Gain);
      osc2Gain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();

      // Wind: looped noise, gain driven by speed.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 500;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      noise.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      noise.start();
    } catch {
      ctx = null;
    }
  }

  /**
   * Follow the engine with throttle and speed.
   * @param {number} throttle 0..1.
   * @param {number} speed airspeed in m/s.
   */
  function setEngine(throttle, speed) {
    if (!ctx || !engineOsc) return;
    const t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(58 + throttle * 95 + speed * 0.25, t, 0.08);
    engineOsc2.frequency.setTargetAtTime(87 + throttle * 140 + speed * 0.4, t, 0.08);
    engineFilter.frequency.setTargetAtTime(320 + throttle * 900, t, 0.1);
    engineGain.gain.setTargetAtTime(0.045 + throttle * 0.075, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.12, speed * 0.0006), t, 0.15);
  }

  /** Two-note chime for a ring pickup. */
  function chime() {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [offset, freq] of [[0, 880], [0.09, 1318.5]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t + offset);
      gain.gain.exponentialRampToValueAtTime(0.22, t + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.5);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t + offset);
      osc.stop(t + offset + 0.55);
    }
  }

  /**
   * A low thud: soft for a rough landing, hard for a crash.
   * @param {boolean} hard true for a crash.
   */
  function thud(hard) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hard ? 90 : 70, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.25);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(hard ? 0.5 : 0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  /** Mute or unmute everything. */
  function setMuted(m) {
    muted = m;
    if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
  }

  return {
    unlock,
    setEngine,
    chime,
    thud,
    setMuted,
    get muted() {
      return muted;
    },
  };
}
