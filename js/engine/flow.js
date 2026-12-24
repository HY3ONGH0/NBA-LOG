// =========================================
// flow.js : 경기 흐름 (v1.07, 순수 함수)
// - 흐름(런): 상대가 못 넣는 동안 연속 득점하면 슛 보너스. 작전 타임으로 끊을 수 있다.
// - 핫핸드: 한 선수가 연속으로 넣으면 그 선수 슛 보너스
// - 속공: 스틸 · 수비 리바운드 뒤 빠른 팀이 달려 나간다
// - 앤드원 · 블록 · 버저비터 · 클러치 타임
// 숫자는 data/match.json의 flow에 있다. 이름이 apply / record / roll로 시작하는 함수는 match를 직접 바꾼다.
// =========================================
import { fastBreakChanceBonus } from './strategy.js';
import { applyFormation, applySpot, setOpen } from './movement.js';
import { getPeriodLength } from './matchClock.js';
import { traitScale, traitWith } from './personality.js';

// ---------- 흐름 (런) ----------
/** side 팀의 흐름 단계 (없으면 null) */
export function momentumOf(match, rules, side) {
  const run = match.run;
  if (!run || run.side !== side) return null;
  let found = null;
  for (const level of rules.flow.momentum) if (run.points >= level.run) found = level;
  return found ? { ...found, points: run.points, level: rules.flow.momentum.indexOf(found) + 1 } : null;
}

export function recordScore(match, side, points) {
  const run = match.run ?? { side: null, points: 0 };
  match.run = run.side === side ? { side, points: run.points + points } : { side, points };
}

// ---------- 핫핸드 ----------
export function streakOf(match, side, slot) {
  return match.streaks?.[side]?.[slot] ?? 0;
}

export function isHot(match, rules, side, slot) {
  return streakOf(match, side, slot) >= rules.flow.hotHand.makes;
}

/** 콜드핸드 (v1.4): 연속 실패. streaks는 +면 연속 성공, -면 연속 실패 */
export function isCold(match, rules, side, slot) {
  return Boolean(rules.flow.coldHand) && -streakOf(match, side, slot) >= rules.flow.coldHand.misses;
}

export function recordShot(match, side, slot, made) {
  const now = streakOf(match, side, slot);
  const sideStreaks = { ...(match.streaks?.[side] ?? {}), [slot]: made ? Math.max(now, 0) + 1 : Math.min(now, 0) - 1 };
  match.streaks = { ...(match.streaks ?? {}), [side]: sideStreaks };
}

/**
 * 핫핸드 · 콜드핸드 · 속공 보정 (probability.js가 부른다)
 * 흐름(모멘텀) 보정은 v1.4부터 mental.js의 흐름 게이지가 맡는다 (런은 화면 표시 · 기록용으로 남긴다)
 */
export function flowModifiers(match, rules, id) {
  const modifiers = [];
  const side = match.offense;
  const shot = ['three', 'mid', 'layup', 'dunk'].includes(id);
  if (shot && isCold(match, rules, side, match.ball)) {
    // 강심장 · 베테랑은 콜드핸드 영향이 줄어든다 (v1.5 성격)
    const member = match.teams[side].roster[match.ball];
    const scale = traitScale(member, rules, 'coldScale');
    const calm = scale < 1 ? ` · ${traitWith(member, rules, 'coldScale').label}` : '';
    modifiers.push({ kind: 'flow', label: `${rules.flow.coldHand.label} (${-streakOf(match, side, match.ball)}연속 실패${calm})`, value: Math.round(rules.flow.coldHand.penalty * scale * 10) / 10 });
  }
  if (shot && isHot(match, rules, side, match.ball)) {
    modifiers.push({ kind: 'flow', label: `${rules.flow.hotHand.label} (${streakOf(match, side, match.ball)}연속 성공)`, value: rules.flow.hotHand.bonus });
  }
  if (match.fastBreak) modifiers.push({ kind: 'flow', label: rules.flow.fastBreak.label, value: rules.flow.fastBreak.bonus });
  return modifiers;
}

// ---------- 작전 타임 ----------
export function timeoutsLeft(match, rules, side) {
  return match.timeouts?.[side] ?? rules.flow.timeouts;
}

/** 공격이 시작될 때(행동 전)만, 남은 작전 타임이 있을 때만 */
export function canCallTimeout(match, rules, side) {
  return !match.finished && match.actionsUsed === 0 && timeoutsLeft(match, rules, side) > 0;
}

/** 작전 타임: 상대 흐름을 끊는다 */
export function applyTimeout(match, rules, side) {
  match.timeouts = { home: timeoutsLeft(match, rules, 'home'), away: timeoutsLeft(match, rules, 'away'), [side]: timeoutsLeft(match, rules, side) - 1 };
  const broken = match.run?.side && match.run.side !== side ? match.run.points : 0;
  if (broken) match.run = { side: null, points: 0 };
  return broken;
}

// ---------- 속공 ----------
/**
 * 스틸 · 수비 리바운드 뒤: 공을 잡은 팀(새 공격 팀)이 더 빠르면 속공이 잘 나온다
 * @param {string} slot - 공을 잡은 선수
 */
export function rollFastBreak(match, rules, rng, slot) {
  const fb = rules.flow.fastBreak;
  const offense = match.teams[match.offense];
  const defense = match.teams[match.offense === 'home' ? 'away' : 'home'];
  const bonus = fastBreakChanceBonus(match, rules, match.offense); // 런앤건이면 속공이 더 자주 (v1.6)
  const chance = clamp(fb.base + bonus + (average(offense, 'SPEED') - average(defense, 'SPEED')) * fb.speedFactor, fb.min, fb.max + bonus);
  if (rng.next() * 100 >= chance) return false;
  match.fastBreak = { slot: ['PG', 'SG', 'SF'].includes(slot) ? slot : 'PG' };
  return true;
}

/** 속공 대형: 공 가진 선수는 하이포스트, 가장 빠른 동료는 골밑으로 달려가 와이드 오픈, 슈터는 윙에서 오픈 */
export function applyFastBreakLayout(match, rules) {
  applyFormation(match, rules);
  const team = match.teams[match.offense];
  const handler = match.fastBreak.slot;
  match.ball = handler;
  applySpot(match, handler, 'highPost');
  setOpen(match, handler, 1);
  const others = Object.keys(team.roster).filter((slot) => slot !== handler);
  const runner = best(team, others, 'SPEED');
  applySpot(match, runner, 'rim');
  setOpen(match, runner, 2);
  const shooter = best(team, others.filter((slot) => slot !== runner), 'THREE');
  applySpot(match, shooter, 'wingTop');
  setOpen(match, shooter, 1);
}

// ---------- 앤드원 · 블록 ----------
/**
 * 레이업 · 덩크 성공 때 파울을 얻으면 자유투 하나
 * @param {{ andOne:number, freeThrow:number }} [extra] - 스킬 보너스 (v1.1, skills.js finishSkills)
 */
export function rollAndOne(match, rules, rng, slot, extra = null) {
  const a = rules.flow.andOne;
  const member = match.teams[match.offense].roster[slot];
  const chance = clamp(a.base + (member.stats.STRENGTH - 75) * a.strengthFactor + (extra?.andOne ?? 0), a.min, a.max);
  if (rng.next() * 100 >= chance) return null;
  const prob = Math.round(clamp(a.freeThrowBase + (member.stats.MID - 75) * a.freeThrowFactor + (extra?.freeThrow ?? 0), a.freeThrowMin, a.freeThrowMax));
  const roll = Math.floor(rng.next() * 100);
  return { prob, roll, made: roll < prob };
}

/**
 * 실패한 골밑 슛 · 미드레인지가 블록이었나: 막은 수비수 칸 (아니면 null)
 * @param {{ bonus:Object<string,{value:number}>, resist:number }} [extra] - 스킬 (v1.1, skills.js blockSkills)
 *   블록 스킬이 있는 수비수도 후보가 되고, 가장 확률이 높은 수비수가 뛰어든다. 주사위는 한 번만 굴린다.
 */
export function rollBlock(match, rules, rng, actionId, extra = null) {
  if (actionId === 'three') return null;
  const b = rules.flow.block;
  const defense = match.teams[match.offense === 'home' ? 'away' : 'home'];
  const inside = actionId === 'layup' || actionId === 'dunk';
  const table = inside ? b.inside : b.mid;
  const first = inside ? best(defense, Object.keys(defense.roster), 'BLOCK') : match.ball;
  const candidates = [first, ...Object.keys(extra?.bonus ?? {}).filter((slot) => slot !== first && (inside || slot === match.ball))];
  const chanceOf = (slot) => clamp(table.base + (defense.roster[slot].stats.BLOCK - b.center) * table.factor + (extra?.bonus?.[slot]?.value ?? 0) - (extra?.resist ?? 0), b.min, b.max);
  const blocker = candidates.reduce((a, c) => (chanceOf(c) > chanceOf(a) ? c : a));
  return rng.next() * 100 < chanceOf(blocker) ? blocker : null;
}

// ---------- 버저비터 · 클러치 ----------
/** 이번 공격이 쿼터의 마지막 공격인가 */
export function isLastPossession(match, rules) {
  return match.periodPossessions === getPeriodLength(match, rules) - 1;
}

/** 4쿼터 · 연장 막판에 점수 차가 적으면 클러치 타임 */
export function isClutch(match, rules) {
  if (match.finished || match.period < rules.periods) return false;
  if (match.period > rules.periods && rules.clutch?.overtime) return true; // 연장전은 항상 클러치 (v1.5)
  const left = getPeriodLength(match, rules) - match.periodPossessions;
  return left <= rules.flow.clutchPossessions && Math.abs(match.score.home - match.score.away) <= rules.flow.clutchMargin;
}

function best(team, slots, key) {
  return slots.reduce((a, b) => (team.roster[b].stats[key] > team.roster[a].stats[key] ? b : a));
}

function average(team, key) {
  const values = Object.values(team.roster).map((member) => member.stats[key]);
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
