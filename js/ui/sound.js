// =========================================
// sound.js : 효과음 (v1.07)
// 소리 파일 없이 브라우저(Web Audio)로 직접 만든다. 드리블 · 패스 · 슛 · 림 · 덩크 · 관중 · 버저 · 휘슬
// 설정의 '효과음'이 꺼져 있으면 아무 소리도 내지 않는다.
// =========================================
import { getState } from '../core/state.js';
import { createRng } from '../core/rng.js';

const noiseRng = createRng(2026); // 잡음 소리용 (게임 판정과 무관하지만 규칙대로 rng.js 사용)

let context = null;
let master = null;

/** 효과음이 켜져 있나 (처음에는 켜짐) */
export function soundOn() {
  return getState().save?.settings?.sound !== false;
}

function audio() {
  if (!context) {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.35;
    master.connect(context.destination);
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

/** 짧은 음 하나: 주파수 from → to, 길이(초), 파형, 크기 */
function tone(ctx, { from, to = from, duration, type = 'sine', volume = 0.5, delay = 0 }) {
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain).connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** 바람 소리 같은 잡음: 관중 함성 · 그물 소리 · 패스 */
function noise(ctx, { duration, filter = 1200, q = 0.8, volume = 0.4, attack = 0.01, delay = 0 }) {
  const start = ctx.currentTime + delay;
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) samples[i] = noiseRng.next() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = filter;
  band.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  source.connect(band).connect(gain).connect(master);
  source.start(start);
}

const SOUNDS = {
  dribble: (ctx) => tone(ctx, { from: 140, to: 60, duration: 0.09, volume: 0.6 }),
  pass: (ctx) => noise(ctx, { duration: 0.18, filter: 2200, volume: 0.15 }),
  shoot: (ctx) => tone(ctx, { from: 300, to: 520, duration: 0.12, type: 'triangle', volume: 0.15 }),
  swish: (ctx) => noise(ctx, { duration: 0.35, filter: 5000, q: 1.5, volume: 0.35, attack: 0.03 }),
  rim: (ctx) => {
    tone(ctx, { from: 620, to: 560, duration: 0.25, type: 'square', volume: 0.12 });
    tone(ctx, { from: 930, to: 880, duration: 0.18, type: 'square', volume: 0.06 });
  },
  dunk: (ctx) => {
    tone(ctx, { from: 120, to: 40, duration: 0.3, volume: 0.8 });
    noise(ctx, { duration: 0.25, filter: 800, volume: 0.3 });
  },
  crowd: (ctx) => noise(ctx, { duration: 1.4, filter: 900, q: 0.4, volume: 0.25, attack: 0.25 }),
  groan: (ctx) => noise(ctx, { duration: 0.8, filter: 400, q: 0.6, volume: 0.15, attack: 0.15 }),
  whistle: (ctx) => {
    tone(ctx, { from: 2900, to: 2800, duration: 0.18, volume: 0.15 });
    tone(ctx, { from: 2900, to: 2750, duration: 0.3, volume: 0.15, delay: 0.22 });
  },
  buzzer: (ctx) => tone(ctx, { from: 180, to: 175, duration: 0.8, type: 'sawtooth', volume: 0.18 }),
  block: (ctx) => {
    tone(ctx, { from: 200, to: 90, duration: 0.15, type: 'square', volume: 0.25 });
    noise(ctx, { duration: 0.2, filter: 1500, volume: 0.2 });
  },
  steal: (ctx) => tone(ctx, { from: 700, to: 300, duration: 0.15, type: 'triangle', volume: 0.2 }),
  perfect: (ctx) => {
    tone(ctx, { from: 880, duration: 0.1, type: 'triangle', volume: 0.2 });
    tone(ctx, { from: 1320, duration: 0.16, type: 'triangle', volume: 0.2, delay: 0.08 });
  },
  skill: (ctx) => tone(ctx, { from: 520, to: 1040, duration: 0.22, type: 'triangle', volume: 0.16 }),
  tick: (ctx) => tone(ctx, { from: 1000, duration: 0.03, type: 'square', volume: 0.05 })
};

/**
 * 효과음 하나를 낸다. 소리가 꺼져 있거나 브라우저가 지원하지 않으면 조용히 넘어간다.
 * @param {keyof SOUNDS} name
 */
export function playSound(name) {
  if (!soundOn() || !SOUNDS[name]) return;
  try {
    const ctx = audio();
    if (ctx) SOUNDS[name](ctx);
  } catch {
    // 소리가 안 나도 게임은 계속된다
  }
}
