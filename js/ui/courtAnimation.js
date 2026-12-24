// =========================================
// courtAnimation.js : 코트 위 행동 애니메이션 (v1.05, 움직임 · 전술 v1.06 → courtMotion.js)
// 기록 한 줄의 event를 보고 공이 날아가고, 선수가 움직이고, 성공 · 실패 배너를 띄운다.
// 계산 결과(성공 여부)는 엔진이 이미 정했다. 여기서는 보여 주기만 한다.
// =========================================
import { el } from './dom.js';
import { RIM_SPOT, LAYUP_SPOT } from './court.js';
import { createMotion } from './courtMotion.js';
import { createEvents } from './courtEvents.js';
import { playSound } from './sound.js';

// 속도 설정 → 시간 배율 (설정 화면에서 고른다)
export const SPEED_FACTORS = { normal: 1, fast: 0.5, off: 0 };

const SHOT_NAMES = { three: '3점슛', mid: '미드레인지', layup: '레이업', dunk: '덩크' };
const TIMING_TEXT = { perfect: ' · 퍼펙트 릴리스!', good: ' · 좋은 타이밍', bad: ' · 타이밍 실수' };

/**
 * @param {{ speed: 'normal'|'fast'|'off' }} options
 */
export function createAnimator({ speed = 'normal' } = {}) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const factor = SPEED_FACTORS[speed] ?? 1;
  const running = new Set();
  const state = { skipping: factor === 0, court: null, ballAt: null };

  /** 애니메이션 하나를 돌리고 끝나면 이어 간다. 건너뛰기 중이면 바로 끝. */
  function run(target, keyframes, duration, extra = {}) {
    if (state.skipping || !target) return Promise.resolve();
    const animation = target.animate(keyframes, { duration: reduced ? Math.min(duration, 1) : duration * factor, fill: 'forwards', ...extra });
    running.add(animation);
    return animation.finished.catch(() => {}).finally(() => running.delete(animation));
  }

  function wait(ms) {
    if (state.skipping) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms * factor);
      running.add({ finish: () => { clearTimeout(timer); resolve(); } });
    });
  }

  // ---------- 좌표 ----------
  function courtRect() {
    return state.court.getBoundingClientRect();
  }

  /** 코트 안 % 좌표 → px */
  function spotToPx(spot) {
    const rect = courtRect();
    return { x: (spot.x / 100) * rect.width, y: (spot.y / 100) * rect.height };
  }

  function token(side, slot) {
    return state.court.querySelector(`.token[data-side="${side}"][data-slot="${slot}"]`);
  }

  /** 선수 손 위치 (공을 잡는 높이) */
  function handOf(side, slot) {
    const t = token(side, slot);
    if (!t) return spotToPx(RIM_SPOT);
    const rect = courtRect();
    const r = t.getBoundingClientRect();
    return { x: r.left - rect.left + r.width / 2, y: r.top - rect.top + r.height * 0.35 };
  }

  function rimPx() {
    return spotToPx(RIM_SPOT);
  }

  // ---------- 그리기 도우미 ----------
  function ensureBall() {
    let ball = state.court.querySelector('.fx-ball');
    if (!ball) {
      ball = el('span', { className: 'fx-ball', attrs: { 'aria-hidden': 'true' } });
      state.court.append(ball);
    }
    return ball;
  }

  function placeBall(point) {
    const ball = ensureBall();
    ball.style.transform = ballTransform(point, 1);
    state.ballAt = point;
    return ball;
  }

  /** 공이 from → to로 날아간다. height: 포물선 높이(px), scale: 가장 높을 때 크기 */
  function flyBall(from, to, duration, { height = 0, peakScale = 1 } = {}) {
    const ball = placeBall(from);
    const frames = [];
    const steps = 14;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const arc = 4 * t * (1 - t); // 0 → 1 → 0
      const point = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - height * arc };
      frames.push({ transform: ballTransform(point, 1 + (peakScale - 1) * arc) });
    }
    state.ballAt = to;
    return run(ball, frames, duration, { easing: 'linear' });
  }

  function moveToken(side, slot, toPx, duration, lift = 0) {
    const t = token(side, slot);
    if (!t) return Promise.resolve();
    const rect = courtRect();
    const r = t.getBoundingClientRect();
    const dx = toPx.x - (r.left - rect.left + r.width / 2);
    const dy = toPx.y - (r.top - rect.top + r.height * 0.35);
    const frames = lift
      ? [
        { transform: 'translateX(-50%)' },
        { transform: `translateX(-50%) translate(${dx * 0.7}px, ${dy * 0.7}px)`, offset: 0.6 },
        { transform: `translateX(-50%) translate(${dx}px, ${dy - lift}px) scale(1.15)`, offset: 0.85 },
        { transform: `translateX(-50%) translate(${dx}px, ${dy}px)` }
      ]
      : [{ transform: 'translateX(-50%)' }, { transform: `translateX(-50%) translate(${dx}px, ${dy}px)` }];
    return run(t, frames, duration, { easing: 'ease-in-out' });
  }

  function jump(side, slot) {
    const t = token(side, slot);
    const base = getComputedStyle(t ?? document.body).transform;
    const start = base && base !== 'none' ? base : 'translateX(-50%)';
    return run(t, [{ transform: start }, { transform: `${start} translateY(-12px)` }, { transform: start }], 320, { fill: 'none' });
  }

  /** 코트 가운데 큰 글씨: 결과를 확실하게 */
  function banner(title, sub, tone, duration = 950) {
    if (state.skipping) return Promise.resolve();
    const node = el('div', { className: `fx-banner fx-banner--${tone}`, attrs: { 'aria-hidden': 'true' } }, [
      el('strong', { className: 'fx-banner__title', text: title }),
      sub ? el('span', { className: 'fx-banner__sub', text: sub }) : null
    ].filter(Boolean));
    state.court.append(node);
    return run(node, [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(0.6)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1.08)', offset: 0.15 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.25 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.8 },
      { opacity: 0, transform: 'translate(-50%, -60%) scale(1)' }
    ], duration).then(() => node.remove());
  }

  function floatText(text, point, tone) {
    if (state.skipping) return Promise.resolve();
    const node = el('span', { className: `fx-float fx-float--${tone}`, text, attrs: { 'aria-hidden': 'true', style: `left:${point.x}px;top:${point.y}px` } });
    state.court.append(node);
    return run(node, [
      { opacity: 0, transform: 'translate(-50%, 0)' },
      { opacity: 1, transform: 'translate(-50%, -24px)', offset: 0.3 },
      { opacity: 0, transform: 'translate(-50%, -48px)' }
    ], 900).then(() => node.remove());
  }

  function burst(point, tone) {
    if (state.skipping) return Promise.resolve();
    const node = el('span', { className: `fx-burst fx-burst--${tone}`, attrs: { 'aria-hidden': 'true', style: `left:${point.x}px;top:${point.y}px` } });
    state.court.append(node);
    return run(node, [
      { opacity: 1, transform: 'translate(-50%, -50%) scale(0.3)' },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(2.4)' }
    ], 500).then(() => node.remove());
  }

  function shake(node, power = 4) {
    return run(node, [
      { transform: 'translate(0, 0)' },
      { transform: `translate(${power}px, -${power / 2}px)` },
      { transform: `translate(-${power}px, ${power / 2}px)` },
      { transform: `translate(${power / 2}px, 0)` },
      { transform: 'translate(0, 0)' }
    ], 260, { fill: 'none' });
  }

  // ---------- 행동별 연출 ----------
  const who = (side) => (side === 'home' ? '내 팀' : '상대');
  const other = (side) => (side === 'home' ? 'away' : 'home');

  async function playPass(entry, event) {
    const from = handOf(entry.side, event.actor);
    if (event.success) {
      playSound('pass');
      await flyBall(from, handOf(entry.side, event.target), 420, { height: 14 });
      await banner('패스 성공', `${who(entry.side)} · ${entry.text}`, 'info', 600);
      return;
    }
    // 수비가 중간에서 가로챈다
    const thief = handOf(other(entry.side), event.target);
    playSound('steal');
    await flyBall(from, thief, 380, { height: 10 });
    await Promise.all([jump(other(entry.side), event.target), banner('패스 가로채기!', `${who(entry.side)} 턴오버 · 공수 교대`, 'bad')]);
  }

  async function playShot(entry, event) {
    const rim = rimPx();
    const name = SHOT_NAMES[event.action] ?? '슛';
    let from = handOf(entry.side, event.actor);

    if (event.action === 'dunk') {
      ensureBall().classList.add('fx-ball--hidden');
      await moveToken(entry.side, event.actor, { x: rim.x - 10, y: rim.y + 6 }, 520, 26);
      ensureBall().classList.remove('fx-ball--hidden');
      from = { x: rim.x - 6, y: rim.y - 22 };
    } else if (event.action === 'layup') {
      await moveToken(entry.side, event.actor, spotToPx(LAYUP_SPOT), 380);
      from = handOf(entry.side, event.actor);
    }

    const long = event.action === 'three' || event.action === 'mid';
    const height = event.action === 'dunk' ? 0 : long ? courtRect().height * 0.42 : courtRect().height * 0.18;
    const duration = event.action === 'dunk' ? 180 : long ? 900 : 520;
    const missSpot = { x: rim.x - 30, y: rim.y + (entry.roll % 2 === 0 ? -22 : 26) };
    const timing = TIMING_TEXT[event.timing] ?? '';
    if (event.action !== 'dunk') playSound('shoot');

    if (event.success) {
      await flyBall(from, { x: rim.x, y: rim.y - 4 }, duration, { height, peakScale: long ? 1.7 : 1.3 });
      playSound(event.action === 'dunk' ? 'dunk' : 'swish');
      await Promise.all([
        flyBall({ x: rim.x, y: rim.y - 4 }, { x: rim.x, y: rim.y + 14 }, 160),
        burst(rim, entry.side === 'home' ? 'good' : 'bad'),
        event.action === 'dunk' ? shake(state.court, 6) : Promise.resolve(),
        floatText(`+${event.points}`, { x: rim.x - 20, y: rim.y - 20 }, entry.side === 'home' ? 'good' : 'bad')
      ]);
      await banner(event.action === 'dunk' ? 'DUNK!' : `${name} 성공!`, `${who(entry.side)} +${event.points}점${timing}`, entry.side === 'home' ? 'good' : 'bad');
      await events.afterMade(entry, event);
      return;
    }
    // 실패: 림을 맞고 튕겨 나간다
    await flyBall(from, { x: rim.x - 2, y: rim.y - 6 }, duration, { height, peakScale: long ? 1.7 : 1.3 });
    const rimNode = state.court.querySelector('.court__rim');
    playSound('rim');
    await Promise.all([
      flyBall({ x: rim.x - 2, y: rim.y - 6 }, missSpot, 300, { height: 30, peakScale: 1.3 }),
      shake(rimNode, 3),
      floatText('노골', { x: rim.x - 20, y: rim.y - 24 }, 'miss')
    ]);
    await banner(`${name} 실패`, `${who(entry.side)} · 림을 맞고 튕겨 나감${timing}`, 'miss');
    if (event.cold) await banner('콜드핸드…', `${who(entry.side)} · 연속 실패 중! 다음 슛 확률 DOWN`, 'cold', 700); // v1.4
  }

  const motion = createMotion({ state, run, token, handOf, spotToPx, moveToken, flyBall, placeBall, ensureBall, banner, jump, who, other });
  const events = createEvents({ state, run, handOf, flyBall, banner, jump, who, other, floatText, rimPx });

  async function playEntry(entry) {
    const event = entry.event;
    if (!event) return;
    events.showSkills(entry, event); // 스킬 이름 (v1.1)
    if (event.kind === 'pass') await playPass(entry, event);
    else if (event.kind === 'drive') await motion.playDrive(entry, event);
    else if (event.kind === 'play') await motion.playTactic(entry, event);
    else if (event.kind === 'shot') await playShot(entry, event);
    else if (event.kind === 'rebound') await events.playRebound(entry, event);
    else if (event.kind === 'block') await events.playBlock(entry, event);
    else if (event.kind === 'andOne') await events.playAndOne(entry, event);
    else if (event.kind === 'fastBreak') await events.playFastBreak(entry, event);
    else if (event.kind === 'timeout') await events.playTimeout(entry, event);
    else if (event.kind === 'scheme') await events.playScheme(entry, event);
    else if (event.kind === 'strategy') await events.playStrategy(entry, event);
    else if (event.kind === 'skill') await events.playSkill(entry, event);
    else if (event.kind === 'sub') await banner('교체', `${who(event.side)} ${event.outName} → ${event.inName}`, 'info', 700); // v1.3
    if (event.kind === 'period' || event.kind === 'end') playSound('buzzer');
    if (event.kind === 'period') await banner(`${event.label} 종료`, event.overtime ? '동점! 연장전으로' : entry.text.split(' · ').slice(1).join(' · '), 'end');
    else if (event.kind === 'end') await banner('경기 종료', entry.text.split(' · ').slice(1).join(' · '), 'end');
    await wait(80);
  }

  return {
    get skipping() {
      return state.skipping;
    },
    /**
     * 이 코트에서 기록 줄들을 차례대로 보여 주고, 끝나면 선수들이 새 자리로 움직인다 (v1.06)
     * @param {{ before?: object, after?: object, rules?: object }} [move]
     */
    async play(court, entries, move = {}) {
      state.court = court;
      state.ballAt = null;
      if (state.skipping) return;
      court.classList.add('court--playing');
      for (const entry of entries) {
        if (state.skipping) break;
        await playEntry(entry);
      }
      if (move.before) await motion.relocate(move.before, move.after, move.rules);
    },
    /** 남은 연출을 모두 건너뛴다 */
    skip() {
      state.skipping = true;
      for (const animation of running) animation.finish();
      running.clear();
    }
  };
}

function ballTransform(point, scale) {
  return `translate(${point.x}px, ${point.y}px) translate(-50%, -50%) scale(${scale})`;
}
