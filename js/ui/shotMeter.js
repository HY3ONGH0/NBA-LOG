// =========================================
// shotMeter.js : 슛 타이밍 미터 (v1.07)
// 슛 버튼을 누르면 바늘이 왔다 갔다 한다. 가운데(초록)에 멈출수록 확률 보너스.
// 클릭 · 스페이스 · 엔터로 멈춘다. 가만히 두면 시간이 지나 보정 없이 쏜다.
// 결과(퍼펙트 · 좋음 · 실수)만 엔진에 넘기고, 확률 계산은 엔진(match.js)이 한다.
// 숫자는 data/match.json의 shotMeter에 있다.
// =========================================
import { el } from './dom.js';
import { playSound } from './sound.js';

/** 슛 선수 능력치로 '좋음' 칸의 반쪽 넓이(%)를 정한다: 잘 쏘는 선수일수록 넓다 */
export function meterZones(option, handler, rules) {
  const meter = rules.shotMeter;
  const statKey = rules.probability.actions[option.id].stat;
  const stat = handler.stats[Array.isArray(statKey) ? statKey[0] : statKey];
  const good = Math.max(meter.good.minHalf, Math.min(meter.good.maxHalf, meter.good.half + (stat - 75) * meter.good.statFactor));
  return { perfect: meter.perfect.half, good };
}

/** 바늘 위치(0~100) → 등급 */
export function gradeOf(position, zones) {
  const distance = Math.abs(position - 50);
  if (distance <= zones.perfect) return 'perfect';
  if (distance <= zones.good) return 'good';
  return 'bad';
}

/**
 * @param {{ option: object, handler: object, rules: object, onDone: (grade: string) => void }} params
 * @returns {HTMLElement}
 */
export function createShotMeter({ option, handler, rules, onDone }) {
  const meter = rules.shotMeter;
  const zones = meterZones(option, handler, rules);
  const needle = el('span', { className: 'shot-meter__needle', attrs: { 'aria-hidden': 'true' } });
  const result = el('span', { className: 'shot-meter__result', attrs: { role: 'status' } });
  const bar = el('span', { className: 'shot-meter__bar', attrs: { 'aria-hidden': 'true' } }, [
    el('span', { className: 'shot-meter__good', attrs: { style: `left:${50 - zones.good}%;width:${zones.good * 2}%` } }),
    el('span', { className: 'shot-meter__perfect', attrs: { style: `left:${50 - zones.perfect}%;width:${zones.perfect * 2}%` } }),
    needle
  ]);
  const root = el('button', {
    className: 'shot-meter',
    attrs: { type: 'button', 'aria-label': `${option.label} 타이밍: 바늘이 가운데 초록 칸에 올 때 누르세요` }
  }, [
    el('span', { className: 'shot-meter__title', text: `${option.label} · ${option.prob}% · 가운데에서 누르세요!` }),
    bar,
    result
  ]);

  let position = 0;
  let done = false;
  const startedAt = performance.now();

  function frame(now) {
    if (done || !root.isConnected) return;
    const elapsed = now - startedAt;
    if (elapsed >= meter.timeoutMs) {
      finish('none');
      return;
    }
    // 0 → 100 → 0 으로 왔다 갔다
    const phase = (elapsed % meter.periodMs) / meter.periodMs;
    position = (phase < 0.5 ? phase * 2 : 2 - phase * 2) * 100;
    needle.style.left = `${position}%`;
    requestAnimationFrame(frame);
  }

  function finish(grade) {
    if (done) return;
    done = true;
    const info = meter[grade];
    const finalProb = Math.round(Math.max(rules.probability.min, Math.min(rules.probability.max, option.prob + info.bonus)));
    const sign = info.bonus > 0 ? '+' : '';
    result.textContent = grade === 'none' ? `시간 초과 · 보정 없음 → ${finalProb}%` : `${info.label} ${sign}${info.bonus} → ${finalProb}%`;
    root.classList.add(`shot-meter--${grade}`);
    playSound(grade === 'perfect' ? 'perfect' : 'shoot');
    setTimeout(() => onDone(grade), 650);
  }

  root.addEventListener('click', () => finish(gradeOf(position, zones)));
  root.addEventListener('keydown', (event) => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      finish(gradeOf(position, zones));
    }
  });
  requestAnimationFrame(frame);
  return root;
}
