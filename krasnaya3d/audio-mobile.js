/**
 * Procedural Web Audio (park wind/water/birds + 6-speed V8/V10 sports engine + turbo BOV
 * + tire screech + car horn + storm thunder + rain) and responsive Mobile Touch Controls.
 */
export function createAudioSystem() {
  let ctx = null;
  let master = null;
  let muted = false;
  let engOsc = null, engOsc2 = null, engSub = null, engFilt = null, engGain = null;
  let ambGain = null, ambFilt = null, driftGain = null, noiseBuf = null;
  let birdTimer = 0;
  let prevGear = 1;
  let wasTurbo = false;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.34;
    master.connect(ctx.destination);

    // Filtered pink-ish noise for park wind / water lapping / rain / thunder
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      ch[i] = (b0 + b1 + b2 + w * 0.04) * 0.45;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf; noise.loop = true;
    ambFilt = ctx.createBiquadFilter();
    ambFilt.type = 'lowpass'; ambFilt.frequency.value = 620;
    ambGain = ctx.createGain(); ambGain.gain.value = 0.22;
    noise.connect(ambFilt); ambFilt.connect(ambGain); ambGain.connect(master);
    noise.start();

    // Multi-harmonic V8/V10 sports engine (dual detuned sawtooth + deep sub triangle)
    engOsc = ctx.createOscillator();
    engOsc.type = 'sawtooth';
    engOsc.frequency.value = 54;

    engOsc2 = ctx.createOscillator();
    engOsc2.type = 'sawtooth';
    engOsc2.frequency.value = 81;

    engSub = ctx.createOscillator();
    engSub.type = 'triangle';
    engSub.frequency.value = 27;

    engFilt = ctx.createBiquadFilter();
    engFilt.type = 'lowpass'; engFilt.frequency.value = 240; engFilt.Q.value = 2.2;
    engGain = ctx.createGain(); engGain.gain.value = 0.0;

    const g1 = ctx.createGain(); g1.gain.value = 0.55;
    const g2 = ctx.createGain(); g2.gain.value = 0.26;
    const g3 = ctx.createGain(); g3.gain.value = 0.48;
    engOsc.connect(g1); g1.connect(engFilt);
    engOsc2.connect(g2); g2.connect(engFilt);
    engSub.connect(g3); g3.connect(engFilt);
    engFilt.connect(engGain); engGain.connect(master);
    engOsc.start(); engOsc2.start(); engSub.start();

    // Filtered bandpass tire-screech synth for Space handbrake drift
    const screech = ctx.createBufferSource();
    screech.buffer = noiseBuf; screech.loop = true;
    const scFilt = ctx.createBiquadFilter();
    scFilt.type = 'bandpass'; scFilt.frequency.value = 1480; scFilt.Q.value = 5.5;
    driftGain = ctx.createGain(); driftGain.gain.value = 0.0;
    screech.connect(scFilt); scFilt.connect(driftGain); driftGain.connect(master);
    screech.start();
  }

  function playEngineStart() {
    ensureStarted();
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // Supercar starter crank -> throaty V8/V12 ignition bark & settle!
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    sub.type = 'triangle';
    osc.frequency.setValueAtTime(42, now);
    osc.frequency.linearRampToValueAtTime(165, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.72);
    sub.frequency.setValueAtTime(24, now);
    sub.frequency.linearRampToValueAtTime(84, now + 0.24);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.72);
    filt.type = 'lowpass'; filt.frequency.setValueAtTime(980, now);
    filt.frequency.exponentialRampToValueAtTime(280, now + 0.74);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.76);
    osc.connect(filt); sub.connect(filt); filt.connect(g); g.connect(master);
    osc.start(now); sub.start(now);
    osc.stop(now + 0.78); sub.stop(now + 0.78);
  }

  function playDriftMultUp(mult = 2) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const base = 392 * Math.pow(1.18, Math.min(5, mult));
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.32, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g); g.connect(master);
    osc.start(now); osc.stop(now + 0.20);
  }

  function playArrivalChime() {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      g.gain.setValueAtTime(0.0001, now + i * 0.11);
      g.gain.linearRampToValueAtTime(0.11, now + i * 0.11 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.34);
      osc.connect(g); g.connect(master);
      osc.start(now + i * 0.11); osc.stop(now + i * 0.11 + 0.36);
    });
  }

  let lastRadarBeepAt = 0;
  function playRadarBeep() {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastRadarBeepAt < 6.0) return;
    lastRadarBeepAt = now;
    [0, 0.11, 0.22].forEach(off => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2480, now + off);
      g.gain.setValueAtTime(0.001, now + off);
      g.gain.linearRampToValueAtTime(0.055, now + off + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.07);
      osc.connect(g); g.connect(master);
      osc.start(now + off); osc.stop(now + off + 0.08);
    });
  }

  function playPoliceRadioBlip() {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    [0, 0.09].forEach((off, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 1120 : 1480, now + off);
      g.gain.setValueAtTime(0.001, now + off);
      g.gain.linearRampToValueAtTime(0.06, now + off + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.065);
      osc.connect(g); g.connect(master);
      osc.start(now + off); osc.stop(now + off + 0.07);
    });
  }

  function playNearMissWhoosh() {
    if (!ctx || muted || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.exponentialRampToValueAtTime(260, now + 0.34);
    bp.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(now); src.stop(now + 0.38);
  }

  function playTurboFlutter() {
    if (!ctx || muted || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now);
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.24);
    bp.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(now); src.stop(now + 0.28);
  }

  function playAirSuspensionHiss() {
    ensureStarted();
    if (!ctx || muted || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2400, now);
    hp.frequency.exponentialRampToValueAtTime(980, now + 0.36);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    src.connect(hp); hp.connect(g); g.connect(master);
    src.start(now); src.stop(now + 0.40);
  }

  function playBackfirePop() {
    if (!ctx || muted || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    [0, 0.095].forEach((delay, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 420 : 540, now + delay);
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.22 : 0.16, now + delay + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.085);
      src.connect(bp); bp.connect(g); g.connect(master);
      src.start(now + delay); src.stop(now + delay + 0.095);
    });
  }

  let lastHornAt = 0;
  function playSguChirp() {
    ensureStarted();
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastHornAt < 0.35) return;
    lastHornAt = now;
    // Authentic Russian VIP/DPS SGU "Крякалка" double rapid frequency sweep!
    [0, 0.16].forEach(off => {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now + off);
      osc.frequency.exponentialRampToValueAtTime(1180, now + off + 0.065);
      osc.frequency.exponentialRampToValueAtTime(480, now + off + 0.13);
      filt.type = 'bandpass'; filt.frequency.value = 1100; filt.Q.value = 1.8;
      g.gain.setValueAtTime(0.001, now + off);
      g.gain.linearRampToValueAtTime(0.18, now + off + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.14);
      osc.connect(filt); filt.connect(g); g.connect(master);
      osc.start(now + off); osc.stop(now + off + 0.15);
    });
  }

  const CAR_AUDIO_PROFILES = {
    ferrari: { pitch: 1.18, harm2: 1.500, filt: 220, horn: [520, 655] },
    skyline: { pitch: 0.94, harm2: 1.335, filt: 120, horn: [410, 505] },
    silvia:  { pitch: 1.04, harm2: 1.250, filt: 160, horn: [440, 540] },
    porsche: { pitch: 1.12, harm2: 1.498, filt: 195, horn: [460, 580] },
    lambo:   { pitch: 0.86, harm2: 1.502, filt: 260, horn: [485, 610] },
  };

  function playHorn(replyNearby = false, carId = 'ferrari') {
    ensureStarted();
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastHornAt < 0.32) return;
    lastHornAt = now;
    const hornFreqs = (CAR_AUDIO_PROFILES[carId] || CAR_AUDIO_PROFILES.ferrari).horn;
    hornFreqs.forEach(freq => {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filt.type = 'lowpass'; filt.frequency.value = 1450;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.02);
      g.gain.setValueAtTime(0.11, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
      osc.connect(filt); filt.connect(g); g.connect(master);
      osc.start(now); osc.stop(now + 0.32);
    });
    if (replyNearby) {
      // Friendly/annoyed double-beep reply from nearby Krasnodar AI driver!
      [0.42, 0.62].forEach(delay => {
        [342, 430].forEach(freq => {
          const osc = ctx.createOscillator();
          const filt = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, now + delay);
          filt.type = 'lowpass'; filt.frequency.value = 1100;
          g.gain.setValueAtTime(0.001, now + delay);
          g.gain.linearRampToValueAtTime(0.065, now + delay + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.14);
          osc.connect(filt); filt.connect(g); g.connect(master);
          osc.start(now + delay); osc.stop(now + delay + 0.16);
        });
      });
    }
  }

  function playThunder(strength = 0.85) {
    if (!ctx || muted || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime + 0.25;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);
    lp.frequency.exponentialRampToValueAtTime(62, now + 2.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.38 * strength, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
    src.connect(lp); lp.connect(g); g.connect(master);
    src.start(now); src.stop(now + 2.7);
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

  function cricket() {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (let k = 0; k < 3; k++) {
      const t0 = now + k * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(4200 + Math.random() * 260, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.016, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.042);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + 0.045);
    }
  }

  function playFireworkBoom() {
    if (!ctx || muted || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + 0.65);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    src.connect(lp); lp.connect(g); g.connect(master);
    src.start(now); src.stop(now + 0.75);
  }

  let lastTramBellAt = 0;
  function playTramBell() {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastTramBellAt < 9.0) return;
    lastTramBellAt = now;
    // Nostalgic Krasnodar Tatra T3 brass tram bell double-ding!
    [0, 0.24].forEach(off => {
      [1318, 2637].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + off);
        g.gain.setValueAtTime(0.0001, now + off);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.08 : 0.035, now + off + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.42);
        osc.connect(g); g.connect(master);
        osc.start(now + off); osc.stop(now + off + 0.45);
      });
    });
  }

  let lastBumpAt = 0;
  function playBump(intensity = 0.6) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastBumpAt < 0.45) return;
    lastBumpAt = now;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    const amp = Math.min(0.28, 0.08 + intensity * 0.18);
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g); g.connect(master);
    osc.start(now); osc.stop(now + 0.18);
  }

  ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, ensureStarted, { once: true }));

  return {
    getAudioContext: () => { ensureStarted(); return ctx; },
    getMasterNode: () => { ensureStarted(); return master; },
    isMuted: () => muted,
    toggleMute() {
      muted = !muted;
      ensureStarted();
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.34, ctx.currentTime, 0.05);
      return muted;
    },
    playArrivalChime,
    playDriftMultUp,
    playEngineStart,
    playBump,
    playHorn,
    playSguChirp,
    playTramBell,
    playThunder,
    playRadarBeep,
    playPoliceRadioBlip,
    playNearMissWhoosh,
    playTurboFlutter,
    playAirSuspensionHiss,
    playBackfirePop,
    playFireworkBoom,
    update(dt, { onFoot, speed, isPark, nearAirport = false, nearSea = false, timeMode, drifting = false, turbo = false, weather = 'clear', exhaust = null, carId = 'ferrari' }) {
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const absSp = Math.abs(speed);
      const kmh = absSp * 3.6;

      // Realistic 6-speed gearbox RPM curve
      let gear = 1;
      let gearMin = 0, gearMax = 44;
      if (speed < -0.5) { gear = 0; gearMin = 0; gearMax = 40; }
      else if (kmh < 44) { gear = 1; gearMin = 0; gearMax = 44; }
      else if (kmh < 82) { gear = 2; gearMin = 30; gearMax = 82; }
      else if (kmh < 120) { gear = 3; gearMin = 66; gearMax = 120; }
      else if (kmh < 158) { gear = 4; gearMin = 104; gearMax = 158; }
      else if (kmh < 196) { gear = 5; gearMin = 140; gearMax = 196; }
      else { gear = 6; gearMin = 178; gearMax = 250; }

      if (!onFoot && gear > prevGear && kmh > 38) {
        playTurboFlutter();
      } else if (!onFoot && gear < prevGear && gear >= 2 && kmh > 55) {
        playBackfirePop();
      }
      if (!onFoot && wasTurbo && !turbo && kmh > 55) {
        playTurboFlutter();
      }
      prevGear = gear;
      wasTurbo = turbo;

      const rpmNorm = Math.max(0, Math.min(1, (kmh - gearMin) / Math.max(12, gearMax - gearMin)));
      if (engGain && engOsc && engOsc2 && engSub && engFilt) {
        const cp = CAR_AUDIO_PROFILES[carId] || CAR_AUDIO_PROFILES.ferrari;
        const pm = (exhaust?.pitchMult || 1.0) * cp.pitch;
        const h2 = (exhaust?.harm2 || cp.harm2);
        const fb = (exhaust?.filtBoost || 0) + cp.filt;
        const gb = exhaust?.gainBoost || 0;
        const targetGain = onFoot ? 0.0 : Math.min(0.32, 0.045 + gb + rpmNorm * 0.14 + (turbo ? 0.06 : 0));
        const idleLope = (kmh < 4 && exhaust && exhaust.id !== 'stock') ? (1 + 0.022 * Math.sin(now * 24)) : 1.0;
        const revBounce = (!onFoot && rpmNorm > 0.94 && kmh > 40) ? (1 - 0.045 * (Math.sin(now * 78) > 0 ? 1 : 0)) : 1.0;
        const baseFreq = (46 + rpmNorm * 112 + (turbo ? 16 : 0)) * pm * idleLope * revBounce;
        engGain.gain.setTargetAtTime(targetGain, now, 0.06);
        engOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
        engOsc2.frequency.setTargetAtTime(baseFreq * h2, now, 0.05);
        engSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
        engFilt.frequency.setTargetAtTime(200 + fb + rpmNorm * 950 + (turbo ? 420 : 0), now, 0.06);
      }
      if (driftGain) {
        const dTarget = (!onFoot && drifting && absSp > 6) ? Math.min(0.18, absSp * 0.0065) : 0.0;
        driftGain.gain.setTargetAtTime(dTarget, now, 0.05);
      }
      if (ambGain && ambFilt) {
        const wet = weather === 'rain' || weather === 'storm';
        const jetBoost = nearAirport ? 0.14 : 0.0;
        const surfWave = nearSea ? (0.14 + 0.12 * Math.sin(now * 1.15)) : 0.0;
        const windRush = (!onFoot && kmh > 115) ? Math.min(0.26, ((kmh - 115) / 140) * 0.26) : 0.0;
        const rainBoost = (weather === 'storm' ? 0.52 : wet ? 0.38 : (timeMode === 'night' ? 0.24 : 0.14)) + jetBoost + surfWave + windRush;
        ambGain.gain.setTargetAtTime(rainBoost, now, 0.20);
        const baseHz = wet ? 1650 : nearSea ? (480 + 260 * Math.sin(now * 1.15)) : nearAirport ? 940 : 620;
        ambFilt.frequency.setTargetAtTime(baseHz + windRush * 3600, now, 0.18);
      }
      if ((isPark || nearSea) && weather === 'clear') {
        birdTimer -= dt;
        if (birdTimer <= 0) {
          birdTimer = timeMode === 'night' ? (2.2 + Math.random() * 3.8) : (3.2 + Math.random() * 5.2);
          if (timeMode === 'night' && !nearSea) cricket();
          else chirp();
        }
      }
    },
  };
}

export function bindTouchControls(keys, { onCam = null, onHorn = null, onMap = null } = {}) {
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
  bind('tcTurbo', 'ShiftLeft');
  bind('tcDrift', 'Space');
  document.getElementById('tcCam')?.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (onCam) onCam();
  });
  document.getElementById('tcHorn')?.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (onHorn) onHorn();
  });
  document.getElementById('tcMap')?.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (onMap) onMap();
  });
}
