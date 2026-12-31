/**
 * Procedural In-Car Radio System: "Радио Краснодар FM" (?v=221)
 * 100% offline WebAudio multi-track groove synthesizer inspired by GTA 6 Vice City FM!
 * Stations:
 *   0: Off
 *   1: 102.7 FM · Кубань Synthwave (112 BPM sunset driving synthwave arpeggio + bass + drums)
 *   2: 106.8 FM · Ночной Дрифт Phonk (126 BPM Memphis/Kuban cowbell phonk + 808 sub + hats)
 *   3: 104.2 FM · Краснодар Chill (88 BPM warm Rhodes chord lo-fi groove)
 */

export const RADIO_STATIONS = [
  { id: 'off',       freq: 'OFF',      name: 'Радио Выкл',           track: 'Тишина города',                      bpm: 0 },
  { id: 'synthwave', freq: '102.7 FM', name: 'Кубань Synthwave',     track: 'Закат на Ставропольской',            bpm: 112 },
  { id: 'phonk',     freq: '106.8 FM', name: 'Ночной Дрифт Phonk',   track: 'Дрифт у Парка Галицкого (123)',      bpm: 126 },
  { id: 'chill',     freq: '104.2 FM', name: 'Краснодар Chill',      track: 'Утро на Кубанской набережной',       bpm: 88 },
  { id: 'trap',      freq: '108.4 FM', name: 'Южный Trap 123',       track: 'Огни ночной Красной (808 Beat)',     bpm: 138 },
  { id: 'house',     freq: '99.5 FM',  name: 'Кубань Deep House',    track: 'Южная ночь · Парк Галицкого',        bpm: 122 },
  { id: 'dnb',       freq: '101.1 FM', name: 'Кубань DnB Highway',   track: 'М-4 Дон · 200 км/ч (Liquid DnB)',    bpm: 168 },
  { id: 'riviera',   freq: '96.3 FM',  name: 'Ривьера Sunset Lounge',track: 'Бриз Геленджика · Чёрное море',      bpm: 104 },
  { id: 'techno',    freq: '109.7 FM', name: 'М-4 Ночной Techno',    track: 'Неон Красной · 134 BPM Drive',       bpm: 134 },
  { id: 'retro',     freq: '105.5 FM', name: 'Кавказ Retro Wave',    track: 'Огни Ривьеры 1986 · Vice FM',        bpm: 118 },
  { id: 'lofi',      freq: '107.7 FM', name: 'Чёрное море Lo-Fi',    track: 'Ночной бриз Анапы · Lo-Fi Beats',    bpm: 82 },
];

export class KrasnodarRadio {
  constructor({ getAudioContext, getMasterNode, isMuted, onToast }) {
    this.getAudioContext = getAudioContext;
    this.getMasterNode = getMasterNode;
    this.isMuted = isMuted;
    this.onToast = onToast || (() => {});

    this.stationIndex = 0; // starts OFF until user presses Q or clicks Radio button
    this.step = 0;
    this.stepAccum = 0;
    this.volumeMult = 1.0; // 0.45 (Тихо) | 1.0 (Норма) | 1.55 (Клуб)
    try {
      const sv = Number(localStorage.getItem('krasnodar3d_radio_vol_v1'));
      if (sv === 0.45 || sv === 1.0 || sv === 1.55) this.volumeMult = sv;
    } catch {}
    this.radioGain = null;
    this.noiseBuf = null;
    this.bannerTimer = null;

    this.btnEl = document.getElementById('radioBtn');
    this.bannerEl = document.getElementById('radioBanner');
    this.bannerFreqEl = document.getElementById('radioFreq');
    this.bannerNameEl = document.getElementById('radioName');
    this.bannerTrackEl = document.getElementById('radioTrack');
    this._syncUi(false);
  }

  _ensureBus() {
    const ctx = this.getAudioContext();
    const master = this.getMasterNode();
    if (!ctx || !master) return null;
    if (!this.radioGain) {
      this.radioGain = ctx.createGain();
      this.radioGain.gain.value = 0.24;
      this.radioGain.connect(master);
    }
    if (!this.noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.2);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }

  getStation() {
    return RADIO_STATIONS[this.stationIndex];
  }

  _playTuningStatic() {
    if (this.isMuted()) return;
    const ctx = this._ensureBus();
    if (!ctx || ctx.state !== 'running' || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.setValueAtTime(2200, now); bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    src.connect(bp); bp.connect(g); g.connect(this.radioGain);
    src.start(now); src.stop(now + 0.09);
  }

  selectStation(idx) {
    const safe = Math.max(0, Math.min(RADIO_STATIONS.length - 1, Number(idx) || 0));
    this.stationIndex = safe;
    this.step = 0;
    this.stepAccum = 0;
    this._ensureBus();
    this._playTuningStatic();
    this._syncUi(true);
    return this.getStation();
  }

  cycleStation() {
    this.stationIndex = (this.stationIndex + 1) % RADIO_STATIONS.length;
    this.step = 0;
    this.stepAccum = 0;
    this._ensureBus();
    this._playTuningStatic();
    this._syncUi(true);
    return this.getStation();
  }

  setStationById(id) {
    const idx = RADIO_STATIONS.findIndex(s => s.id === id);
    if (idx < 0) return;
    this.stationIndex = idx;
    this.step = 0;
    this.stepAccum = 0;
    this._ensureBus();
    this._syncUi(true);
  }

  _syncUi(showBanner) {
    const st = this.getStation();
    if (this.btnEl) {
      this.btnEl.textContent = st.id === 'off' ? 'Q · Радио' : `♪ ${st.freq}`;
      this.btnEl.classList.toggle('active', st.id !== 'off');
    }
    const mini = document.getElementById('radioMiniPill');
    const miniTxt = document.getElementById('radioMiniText');
    if (mini && miniTxt) {
      mini.classList.toggle('show', st.id !== 'off');
      if (st.id !== 'off') miniTxt.textContent = `${st.freq} · ${st.name}`;
    }
    if (showBanner && this.bannerEl) {
      if (this.bannerFreqEl) this.bannerFreqEl.textContent = st.freq;
      if (this.bannerNameEl) this.bannerNameEl.textContent = st.name;
      if (this.bannerTrackEl) this.bannerTrackEl.textContent = st.track;
      this.bannerEl.classList.add('show');
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(() => this.bannerEl.classList.remove('show'), 3200);
    }
  }

  _kick(ctx, t, punch = 1.0) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 * punch, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.14);
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(g); g.connect(this.radioGain);
    osc.start(t); osc.stop(t + 0.21);
  }

  _snare(ctx, t, vol = 0.22) {
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 1100;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(hp); hp.connect(g); g.connect(this.radioGain);
    src.start(t); src.stop(t + 0.15);
  }

  _hat(ctx, t, vol = 0.08) {
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    src.connect(hp); hp.connect(g); g.connect(this.radioGain);
    src.start(t); src.stop(t + 0.045);
  }

  _tone(ctx, t, freq, dur, type = 'sawtooth', vol = 0.14, cutoff = 1400) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoff, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(180, cutoff * 0.35), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt); filt.connect(g); g.connect(this.radioGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  _cowbell(ctx, t, freq, vol = 0.16) {
    // Classic 808 drift phonk dual-square bandpass cowbell!
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = freq * 1.15; bp.Q.value = 2.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    bp.connect(g); g.connect(this.radioGain);
    [1.0, 1.498].forEach(m => {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(freq * m, t);
      o.connect(bp);
      o.start(t); o.stop(t + 0.19);
    });
  }

  _triggerStep(ctx, st, s) {
    const now = ctx.currentTime + 0.015;
    const bar = Math.floor(s / 16) % 4;
    const beat = s % 16;

    if (st.id === 'synthwave') {
      // Vice-City Sunset Synthwave (A minor -> F -> C -> G)
      const roots = [55.0, 43.65, 65.41, 49.0];
      const arps = [
        [220, 261.6, 329.6, 440],
        [174.6, 220, 261.6, 349.2],
        [261.6, 329.6, 392.0, 523.2],
        [196.0, 246.9, 293.7, 392.0],
      ];
      if (beat % 4 === 0) this._kick(ctx, now, 1.0);
      if (beat === 4 || beat === 12) this._snare(ctx, now, 0.24);
      if (beat % 2 === 1) this._hat(ctx, now, 0.065);
      // Driving 8th-note rolling analog bass
      if (beat % 2 === 0) this._tone(ctx, now, roots[bar], 0.16, 'sawtooth', 0.18, 620);
      // Shimmering 16th-note sunset arp
      const note = arps[bar][beat % 4];
      this._tone(ctx, now, note, 0.14, 'triangle', 0.095, 2200);
      if (beat === 0) {
        arps[bar].slice(0, 3).forEach(f => this._tone(ctx, now, f * 0.5, 0.85, 'sawtooth', 0.045, 900));
      }
    } else if (st.id === 'phonk') {
      // Krasnodar Night Drift Phonk (punchy 808 + cowbell hook)
      const cowNotes = [587.3, 0, 587.3, 698.5, 0, 659.3, 587.3, 0, 523.3, 0, 587.3, 0, 698.5, 659.3, 523.3, 0];
      const subRoots = [46.25, 46.25, 41.20, 43.65];
      if (beat === 0 || beat === 6 || beat === 10) this._kick(ctx, now, 1.18);
      if (beat === 4 || beat === 12) this._snare(ctx, now, 0.26);
      this._hat(ctx, now, beat % 2 === 0 ? 0.075 : 0.04);
      if (beat === 0 || beat === 10) this._tone(ctx, now, subRoots[bar], 0.38, 'sine', 0.26, 260);
      const cn = cowNotes[beat];
      if (cn > 0) this._cowbell(ctx, now, cn * (bar === 3 ? 0.89 : 1.0), 0.13);
    } else if (st.id === 'chill') {
      // Krasnodar Morning Chill Rhodes lo-fi
      const chords = [
        [261.6, 329.6, 392.0, 493.9], // Cmaj7
        [220.0, 261.6, 329.6, 392.0], // Am7
        [174.6, 220.0, 261.6, 329.6], // Fmaj7
        [196.0, 246.9, 293.7, 349.2], // G7
      ];
      if (beat === 0 || beat === 10) this._kick(ctx, now, 0.85);
      if (beat === 4 || beat === 12) this._snare(ctx, now, 0.12);
      if (beat % 4 === 2) this._hat(ctx, now, 0.045);
      if (beat === 0) {
        chords[bar].forEach(f => this._tone(ctx, now, f, 1.15, 'sine', 0.055, 1100));
        this._tone(ctx, now, chords[bar][0] * 0.5, 0.9, 'triangle', 0.12, 420);
      } else if (beat === 6 || beat === 14) {
        const f = chords[bar][(beat + bar) % 4] * 1.5;
        this._tone(ctx, now, f, 0.32, 'sine', 0.05, 1400);
      }
    } else if (st.id === 'trap') {
      // Southern Russian 808 Trap Beat (heavy gliding sub + crisp hi-hat rolls + moody minor bell)
      const sub = [49.0, 49.0, 38.89, 43.65][bar]; // G1 -> Eb1 -> F1
      const bell = [392.0, 0, 466.16, 0, 587.33, 0, 523.25, 0, 466.16, 0, 392.0, 0, 349.23, 0, 392.0, 0];
      if (beat === 0 || beat === 7 || beat === 10) this._kick(ctx, now, 1.25);
      if (beat === 8) this._snare(ctx, now, 0.28);
      // Fast trap hi-hat rolls on beats 11-15!
      this._hat(ctx, now, beat >= 11 ? 0.095 : (beat % 2 === 0 ? 0.07 : 0.035));
      if (beat === 0 || beat === 10) this._tone(ctx, now, sub, 0.52, 'sine', 0.28, 220);
      const bn = bell[beat];
      if (bn > 0) this._tone(ctx, now, bn, 0.36, 'triangle', 0.11, 2600);
    } else if (st.id === 'house') {
      // Smooth 4-on-the-floor Kuban Deep House (F#m7 -> Dmaj7 -> Bm7 -> C#m7)
      const bass = [46.25, 36.71, 30.87, 34.65][bar];
      const stab = [
        [185.0, 220.0, 277.2, 329.6],
        [146.8, 185.0, 220.0, 277.2],
        [123.5, 146.8, 185.0, 220.0],
        [138.6, 164.8, 207.7, 246.9],
      ][bar];
      if (beat % 4 === 0) this._kick(ctx, now, 1.05);
      if (beat === 4 || beat === 12) this._snare(ctx, now, 0.19);
      if (beat % 4 === 2) this._hat(ctx, now, 0.08);
      if (beat === 0 || beat === 3 || beat === 6 || beat === 10 || beat === 14) {
        this._tone(ctx, now, bass * 2, 0.18, 'sawtooth', 0.17, 480);
      }
      if (beat === 0 || beat === 6 || beat === 11) {
        stab.forEach(f => this._tone(ctx, now, f, 0.26, 'triangle', 0.055, 1550));
      }
    } else if (st.id === 'dnb') {
      // High-energy 168 BPM Liquid Drum'n'Bass for 161 km highway runs!
      const sub = [55.0, 49.0, 43.65, 65.41][bar]; // A1 -> G1 -> F1 -> C2
      const pad = [
        [220.0, 261.63, 329.63, 392.0],
        [196.0, 246.94, 293.66, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [261.63, 329.63, 392.0, 493.88],
      ][bar];
      if (beat === 0 || beat === 10) this._kick(ctx, now, 1.15);
      if (beat === 4 || beat === 12) this._snare(ctx, now, 0.30);
      this._hat(ctx, now, beat % 2 === 0 ? 0.08 : 0.045);
      if (beat === 0 || beat === 10) this._tone(ctx, now, sub, 0.38, 'sine', 0.26, 260);
      if (beat === 0) {
        pad.forEach(f => this._tone(ctx, now, f, 0.85, 'triangle', 0.045, 2200));
      }
    } else if (st.id === 'riviera') {
      // Warm 104 BPM Black Sea coastal sunset synth-lounge
      const bass = [65.41, 73.42, 82.41, 73.42][bar];
      const ch = [
        [261.63, 329.63, 392.0, 493.88],
        [293.66, 349.23, 440.0, 523.25],
        [329.63, 392.0, 493.88, 587.33],
        [293.66, 349.23, 440.0, 523.25],
      ][bar];
      if (beat === 0 || beat === 8) this._kick(ctx, now, 0.85);
      if (beat === 4 || beat === 12) this._hat(ctx, now, 0.055);
      if (beat === 0 || beat === 6 || beat === 10) this._tone(ctx, now, bass, 0.36, 'sine', 0.22, 320);
      if (beat % 4 === 0) this._tone(ctx, now, ch[(beat / 4) % 4], 0.42, 'triangle', 0.07, 1650);
    } else if (st.id === 'techno') {
      // Driving 134 BPM German/Kuban midnight Autobahn techno
      const bass = [55.0, 55.0, 61.74, 49.0][bar];
      if (beat % 4 === 0) this._kick(ctx, now, 1.25);
      if (beat % 4 === 2) this._hat(ctx, now, 0.09);
      if (beat % 2 === 1) this._tone(ctx, now, bass, 0.14, 'sawtooth', 0.18, 420 + (beat % 8) * 90);
      if (beat === 4 || beat === 12) this._snare(ctx, now, 0.24);
    } else if (st.id === 'retro') {
      // 118 BPM 1986 Vice City / Black Sea Riviera retro-wave synth brass + gated snare!
      const bass = [65.41, 73.42, 82.41, 55.0][bar];
      const lead = [[261.6, 329.6, 392.0, 523.3], [293.7, 349.2, 440.0, 587.3], [329.6, 392.0, 493.9, 659.3], [220.0, 261.6, 329.6, 440.0]][bar];
      if (beat === 0 || beat === 8) this._kick(ctx, now, 1.05);
      if (beat === 4 || beat === 12) this._snare(ctx, now, 0.30);
      if (beat % 2 === 0) this._tone(ctx, now, bass, 0.22, 'sawtooth', 0.15, 580);
      if (beat === 0 || beat === 6 || beat === 10 || beat === 14) {
        this._tone(ctx, now, lead[(beat / 2) % 4], 0.32, 'sawtooth', 0.10, 1950);
      }
    } else if (st.id === 'lofi') {
      // Mellow 82 BPM Black Sea midnight Lo-Fi hip-hop chords + soft boom-bap groove!
      const bass = [73.42, 65.41, 58.27, 61.74][bar];
      const ch = [
        [293.66, 349.23, 440.0, 523.25],
        [261.63, 329.63, 392.0, 493.88],
        [233.08, 293.66, 349.23, 440.0],
        [246.94, 293.66, 369.99, 440.0],
      ][bar];
      if (beat === 0 || beat === 10) this._kick(ctx, now, 0.72);
      if (beat === 4 || beat === 12) this._snare(ctx, now, 0.14);
      if (beat % 2 === 0) this._hat(ctx, now, 0.032);
      if (beat === 0) {
        this._tone(ctx, now, bass, 0.65, 'sine', 0.22, 260);
        for (const f of ch) this._tone(ctx, now, f, 0.72, 'triangle', 0.038, 1250);
      }
    }
  }

  cycleVolume() {
    this.volumeMult = this.volumeMult < 0.7 ? 1.0 : this.volumeMult < 1.3 ? 1.55 : 0.45;
    try { localStorage.setItem('krasnodar3d_radio_vol_v1', String(this.volumeMult)); } catch {}
    return this.volumeMult < 0.7 ? 'Тихо' : this.volumeMult > 1.3 ? 'Клуб' : 'Норма';
  }

  update(dt, onFoot) {
    const st = this.getStation();
    if (st.id === 'off' || this.isMuted()) return 0;
    const ctx = this._ensureBus();
    if (!ctx || ctx.state !== 'running') return 0;
    if (this.radioGain) {
      // Softly muffle radio when stepping outside the car (realistic GTA open-door vibe!)
      this.radioGain.gain.setTargetAtTime((onFoot ? 0.06 : 0.24) * this.volumeMult, ctx.currentTime, 0.12);
    }
    const stepDur = 60 / (st.bpm * 4); // 16th-note step
    this.stepAccum += dt;
    while (this.stepAccum >= stepDur) {
      this.stepAccum -= stepDur;
      this._triggerStep(ctx, st, this.step);
      this.step = (this.step + 1) % 64;
    }
    const beatPhase = ((this.step % 4) + this.stepAccum / stepDur) / 4;
    return Math.pow(Math.max(0, 1 - beatPhase * 1.8), 2);
  }
}
