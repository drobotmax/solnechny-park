/**
 * Procedural Web Audio (park wind/water/birds + dynamic Ferrari engine + night rain)
 * and responsive Mobile Touch Controls for Krasnodar 3D.
 */
export function createAudioSystem() {
  let ctx = null;
  let master = null;
  let muted = false;
  let engOsc = null, engGain = null, ambGain = null;
  let birdTimer = 0;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.32;
    master.connect(ctx.destination);

    // Filtered pink-ish noise for park wind / water lapping / night rain
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      ch[i] = (b0 + b1 + b2 + w * 0.04) * 0.45;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 620;
    ambGain = ctx.createGain(); ambGain.gain.value = 0.22;
    noise.connect(filt); filt.connect(ambGain); ambGain.connect(master);
    noise.start();

    // Smooth sawtooth+lowpass engine purr when driving
    engOsc = ctx.createOscillator();
    engOsc.type = 'sawtooth';
    engOsc.frequency.value = 54;
    const engFilt = ctx.createBiquadFilter();
    engFilt.type = 'lowpass'; engFilt.frequency.value = 220;
    engGain = ctx.createGain(); engGain.gain.value = 0.0;
    engOsc.connect(engFilt); engFilt.connect(engGain); engGain.connect(master);
    engOsc.start();
  }

  function chirp() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const base = 2400 + Math.random() * 1400;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.16);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.035, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g); g.connect(master);
    osc.start(now); osc.stop(now + 0.20);
  }

  ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, ensureStarted, { once: true }));

  return {
    toggleMute() {
      muted = !muted;
      ensureStarted();
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.32, ctx.currentTime, 0.05);
      return muted;
    },
    update(dt, { onFoot, speed, isPark, timeMode }) {
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const absSp = Math.abs(speed);
      if (engGain && engOsc) {
        const targetGain = onFoot ? 0.0 : Math.min(0.24, 0.05 + absSp * 0.008);
        engGain.gain.setTargetAtTime(targetGain, now, 0.08);
        engOsc.frequency.setTargetAtTime(52 + absSp * 5.2, now, 0.08);
      }
      if (ambGain) {
        const rainBoost = timeMode === 'night' ? 0.34 : 0.16;
        ambGain.gain.setTargetAtTime(rainBoost, now, 0.2);
      }
      if (isPark && timeMode !== 'night') {
        birdTimer -= dt;
        if (birdTimer <= 0) {
          birdTimer = 3.5 + Math.random() * 6.0;
          chirp();
        }
      }
    },
  };
}

export function bindTouchControls(keys) {
  const bind = (id, code) => {
    const el = document.getElementById(id);
    if (!el) return;
    const on = e => { e.preventDefault(); keys[code] = true; };
    const off = e => { e.preventDefault(); keys[code] = false; };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  };
  bind('tcLeft', 'KeyA');
  bind('tcRight', 'KeyD');
  bind('tcUp', 'KeyW');
  bind('tcDown', 'KeyS');
}
