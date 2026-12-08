// Procedural Web Audio API Music Box & Chime Engine with Delay + Lowpass Reverb

let audioCtx = null;
let reverbBus = null;

function getCtx() {
  if (!audioCtx && typeof window !== 'undefined') {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  if (audioCtx && !reverbBus) {
    // Lush Delay + Lowpass feedback loop for ethereal celesta resonance
    const input = audioCtx.createGain();
    const delay = audioCtx.createDelay(1.0);
    const feedback = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();
    const wetGain = audioCtx.createGain();

    delay.delayTime.value = 0.28;
    feedback.gain.value = 0.34;
    filter.type = 'lowpass';
    filter.frequency.value = 2200;
    wetGain.gain.value = 0.38;

    input.connect(audioCtx.destination); // dry
    input.connect(delay);
    delay.connect(filter);
    filter.connect(feedback);
    feedback.connect(delay);
    filter.connect(wetGain);
    wetGain.connect(audioCtx.destination);

    reverbBus = input;
  }
  return audioCtx;
}

const CHIME_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export function playChime(index = 0, volume = 0.14) {
  const ctx = getCtx();
  if (!ctx || !reverbBus) return;

  const now = ctx.currentTime;
  const freq = CHIME_SCALE[((index % CHIME_SCALE.length) + CHIME_SCALE.length) % CHIME_SCALE.length];

  const osc = ctx.createOscillator();
  const overtone = audioCtx.createOscillator();
  const gain = ctx.createGain();
  const overtoneGain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  overtone.type = 'triangle';
  overtone.frequency.setValueAtTime(freq * 2, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

  overtoneGain.gain.setValueAtTime(0.001, now);
  overtoneGain.gain.exponentialRampToValueAtTime(volume * 0.25, now + 0.01);
  overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

  osc.connect(gain);
  overtone.connect(overtoneGain);
  overtoneGain.connect(gain);
  gain.connect(reverbBus);

  osc.start(now);
  overtone.start(now);
  osc.stop(now + 1.45);
  overtone.stop(now + 0.6);
}

export function playStarBurst() {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
  notes.forEach((freq, i) => {
    setTimeout(() => {
      const ctx = getCtx();
      if (!ctx || !reverbBus) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
      osc.connect(gain);
      gain.connect(reverbBus);
      osc.start(now);
      osc.stop(now + 1.25);
    }, i * 65);
  });
}

// Gentle filtered-noise fingertip wipe on steamy glass
export function playGlassWipe(duration = 1.6) {
  const ctx = getCtx();
  if (!ctx || !reverbBus) return;
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04; // soft pink-ish noise
    data[i] = last * 1.4;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(950, ctx.currentTime);
  filter.frequency.linearRampToValueAtTime(1450, ctx.currentTime + duration * 0.6);
  filter.Q.value = 1.8;

  const gain = ctx.createGain();
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.045, now + 0.25);
  gain.gain.linearRampToValueAtTime(0.032, now + duration * 0.75);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + duration + 0.05);
}

// Delicate water droplet blip
export function playWaterDrop() {
  const ctx = getCtx();
  if (!ctx || !reverbBus) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  const base = 780 + Math.random() * 320;
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.085);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.045, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

  osc.connect(gain);
  gain.connect(reverbBus);
  osc.start(now);
  osc.stop(now + 0.16);
}

export const CAROLS = [
  {
    id: 'jingle',
    name: 'Jingle Bells',
    notes: [
      [659.25, 0.25], [659.25, 0.25], [659.25, 0.5],
      [659.25, 0.25], [659.25, 0.25], [659.25, 0.5],
      [659.25, 0.25], [783.99, 0.25], [523.25, 0.35], [587.33, 0.15], [659.25, 0.8],
      [698.46, 0.25], [698.46, 0.25], [698.46, 0.35], [698.46, 0.15],
      [698.46, 0.25], [659.25, 0.25], [659.25, 0.25], [659.25, 0.25],
      [659.25, 0.25], [587.33, 0.25], [587.33, 0.25], [659.25, 0.25], [587.33, 0.5], [783.99, 0.5],
    ],
  },
  {
    id: 'silent',
    name: 'Silent Night',
    notes: [
      [392.0, 0.55], [440.0, 0.22], [392.0, 0.45], [329.63, 0.95],
      [392.0, 0.55], [440.0, 0.22], [392.0, 0.45], [329.63, 0.95],
      [587.33, 0.65], [587.33, 0.35], [493.88, 0.95],
      [523.25, 0.65], [523.25, 0.35], [392.0, 0.95],
      [440.0, 0.6], [440.0, 0.35], [523.25, 0.5], [493.88, 0.22], [440.0, 0.35],
      [392.0, 0.55], [440.0, 0.22], [392.0, 0.4], [329.63, 1.0],
    ],
  },
  {
    id: 'merry',
    name: 'We Wish You a Merry Xmas',
    notes: [
      [392.0, 0.32], [523.25, 0.32], [523.25, 0.18], [587.33, 0.18], [523.25, 0.18], [493.88, 0.18],
      [440.0, 0.32], [440.0, 0.32], [440.0, 0.32],
      [587.33, 0.32], [587.33, 0.18], [659.25, 0.18], [587.33, 0.18], [523.25, 0.18],
      [493.88, 0.32], [392.0, 0.32], [392.0, 0.32],
      [659.25, 0.32], [659.25, 0.18], [698.46, 0.18], [659.25, 0.18], [587.33, 0.18],
      [523.25, 0.35], [440.0, 0.35], [392.0, 0.18], [392.0, 0.18],
      [440.0, 0.32], [587.33, 0.32], [493.88, 0.32], [523.25, 0.8],
    ],
  },
];

export class MusicBoxPlayer {
  constructor(onBeat) {
    this.isPlaying = false;
    this.timer = null;
    this.step = 0;
    this.trackIndex = 0;
    this.onBeat = onBeat;
  }

  setTrack(idx) {
    this.trackIndex = idx % CAROLS.length;
    this.step = 0;
    if (this.isPlaying) {
      if (this.timer) clearTimeout(this.timer);
      this.scheduleNext();
    }
  }

  start() {
    if (this.isPlaying) return;
    getCtx();
    this.isPlaying = true;
    this.scheduleNext();
  }

  stop() {
    this.isPlaying = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  scheduleNext() {
    if (!this.isPlaying) return;
    const notes = CAROLS[this.trackIndex].notes;
    const [freq, dur] = notes[this.step % notes.length];
    this.playNote(freq);
    if (this.onBeat) this.onBeat(freq);
    this.step += 1;
    this.timer = setTimeout(() => this.scheduleNext(), dur * 920);
  }

  playNote(freq) {
    const ctx = getCtx();
    if (!ctx || !reverbBus) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const g2 = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.085, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

    g2.gain.value = 0.22;

    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(reverbBus);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.95);
    osc2.stop(now + 0.95);
  }
}

export class MicAudioAnalyzer {
  constructor() {
    this.stream = null;
    this.analyser = null;
    this.data = null;
    this.active = false;
  }

  async start() {
    const ctx = getCtx();
    if (!ctx) throw new Error('AudioContext unavailable');
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    const source = ctx.createMediaStreamSource(this.stream);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.78;
    source.connect(this.analyser);
    this.data = new Uint8Array(this.analyser.frequencyBinCount);
    this.active = true;
  }

  getEnergy() {
    if (!this.active || !this.analyser || !this.data) return 0;
    this.analyser.getByteFrequencyData(this.data);
    let sum = 0;
    const bins = 24;
    for (let i = 0; i < bins; i++) {
      sum += this.data[i];
    }
    return Math.min(1.5, (sum / (bins * 255)) * 2.2);
  }

  stop() {
    this.active = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.analyser = null;
    this.data = null;
  }
}
