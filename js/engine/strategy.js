// =========================================
// strategy.js : 팀 공격 전략 (v1.6, DOM 접근 없음, 순수 함수)
//
// 팀마다 공격 전략을 하나 쓴다: 균형 · 픽앤롤 중심 · 모션 오펜스 · 아이솔레이션 · 런앤건
//   match.strategy = { home: 'motion', away: 'isolation' }
// 전략은 관련 행동을 강하게, 맞지 않는 행동을 약하게 만든다 (data/match.json의 strategies.list[id].mods)
// 런앤건은 속공 확률 · 속공 보너스가 오르고, 코트 위 선수가 더 빨리 지친다.
// 바꾸기: 쿼터가 시작될 때 · 작전 타임마다 바꿀 기회가 생긴다 (match.strategyChanges, 최대 max)
// 이름이 apply · refresh로 시작하는 함수는 match를 직접 바꾼다.
// =========================================
import { findStar } from './defense.js';
import { coachOf, coachValue, strategyBoostOf } from './coach.js';

const SIDES = ['home', 'away'];

/** 전략 정의 목록 { id: { label, desc, mods, ... } } */
export function strategyList(rules) {
  return rules.strategies?.list ?? {};
}

/** side 팀이 지금 쓰는 전략 id */
export function strategyIdOf(match, side) {
  return match.strategy?.[side] ?? 'balanced';
}

/** side 팀이 지금 쓰는 전략 정의 (없으면 null) */
export function strategyOf(match, rules, side) {
  return strategyList(rules)[strategyIdOf(match, side)] ?? null;
}

/** 경기 시작 때 전략과 바꿀 수 있는 횟수 */
export function createStrategy(teams, rules) {
  const list = strategyList(rules);
  const strategy = {};
  const changes = {};
  for (const side of SIDES) {
    // 팀 전략이 없으면 감독이 잘 쓰는 전략으로 시작 (v1.7)
    const favored = rules.coaches?.[teams[side].coach]?.favoredStrategy;
    strategy[side] = list[teams[side].strategy] ? teams[side].strategy : list[favored] ? favored : 'balanced';
    changes[side] = rules.strategies?.changes.start ?? 0;
  }
  return { strategy, startStrategy: { ...strategy }, strategyChanges: changes };
}

/** 남은 전략 변경 기회 */
export function strategyChangesLeft(match, side) {
  return match.strategyChanges?.[side] ?? 0;
}

/** 지금 전략을 바꿀 수 있나: 경기 중 · 공격이 시작될 때(첫 행동 전) · 기회가 남았을 때 */
export function canChangeStrategy(match, rules, side) {
  return Boolean(rules.strategies) && !match.finished && match.actionsUsed === 0 && strategyChangesLeft(match, side) > 0;
}

/** 전략 바꾸기 (match를 직접 바꿈). 못 바꾸면 오류 */
export function applyStrategy(match, rules, side, id) {
  if (!strategyList(rules)[id]) throw new Error(`없는 전략입니다: ${id}`);
  if (!canChangeStrategy(match, rules, side)) throw new Error('지금은 전략을 바꿀 수 없습니다');
  if (strategyIdOf(match, side) === id) throw new Error('이미 쓰고 있는 전략입니다');
  match.strategy = { ...(match.strategy ?? {}), [side]: id };
  match.strategyChanges = { ...(match.strategyChanges ?? {}), [side]: strategyChangesLeft(match, side) - 1 };
}

/** 바꿀 기회를 더한다 (쿼터 시작: 두 팀 모두 / 작전 타임: 부른 팀) */
export function refreshStrategyChanges(match, rules, sides, amount) {
  const c = rules.strategies?.changes;
  if (!c || !amount) return;
  const next = { ...(match.strategyChanges ?? {}) };
  for (const side of sides) next[side] = Math.min(c.max, (next[side] ?? 0) + amount);
  match.strategyChanges = next;
}

/** 조건(when)이 맞나 */
function whenMet(when, match) {
  if (!when) return true;
  if (when === 'afterPass') return Boolean(match.lastPasser);
  if (when === 'noPass') return !match.lastPasser;
  if (when === 'early') return match.actionsUsed === 0;
  if (when === 'star') return match.ball === findStar(match.teams[match.offense]);
  return false;
}

/**
 * 전략 보정 (probability.js가 부른다)
 * 감독이 이 전략을 잘 쓰면 좋은 효과(+)가 x배 (v1.7, coach.strategyBoost). 이름 뒤에 ◈
 * @returns {{kind:'strategy', label:string, value:number}[]}
 */
export function strategyModifiers(match, rules, id, isPlay = false) {
  const strategy = strategyOf(match, rules, match.offense);
  if (!strategy) return [];
  const boost = strategyBoostOf(match, rules, match.offense, strategyIdOf(match, match.offense));
  const mark = boost !== 1 ? ` ◈${coachOf(match, rules, match.offense).nameKo}` : '';
  const modifiers = [];
  for (const mod of strategy.mods ?? []) {
    const list = isPlay ? mod.plays : mod.actions;
    if (!list?.includes(id) || !whenMet(mod.when, match)) continue;
    const value = Math.round(mod.value * (mod.value > 0 ? boost : 1) * 10) / 10;
    modifiers.push({ kind: 'strategy', label: `전략: ${strategy.short}${mod.note ? ` (${mod.note})` : ''}${value > 0 ? mark : ''}`, value });
  }
  if (!isPlay && match.fastBreak && strategy.fastBreakBonus && ['three', 'mid', 'layup', 'dunk'].includes(id)) {
    modifiers.push({ kind: 'strategy', label: `전략: ${strategy.short} (속공)${mark}`, value: Math.round(strategy.fastBreakBonus * boost * 10) / 10 });
  }
  return modifiers;
}

/** 속공 확률 보너스 (공을 잡은 팀의 전략) */
export function fastBreakChanceBonus(match, rules, side) {
  return (strategyOf(match, rules, side)?.fastBreakChance ?? 0) + coachValue(match, rules, side, 'fastBreakChance', 0); // 팻 라일리 (v1.7)
}

/** 코트 위 체력 소모 배수 (런앤건은 더 지친다) */
export function drainScaleOf(match, rules, side) {
  return (strategyOf(match, rules, side)?.drainScale ?? 1) * coachValue(match, rules, side, 'drainScale', 1); // 스포엘스트라 (v1.7)
}

/**
 * AI 전략 변경: 4쿼터부터 많이 지고 있으면 런앤건으로 몰아치고, 크게 앞서면 원래 전략으로 돌아온다.
 * (무작위 없음) 바꿀 필요가 없으면 null
 * @returns {{ id:'strategy', target:string, side:string }|null}
 */
export function chooseAiStrategy(match, rules, side) {
  const policy = rules.strategies?.ai;
  if (!policy || match.period < policy.minPeriod || !canChangeStrategy(match, rules, side)) return null;
  const other = side === 'home' ? 'away' : 'home';
  const diff = match.score[side] - match.score[other];
  const current = strategyIdOf(match, side);
  const home = match.startStrategy?.[side] ?? 'balanced';
  let target = null;
  if (diff <= -policy.trailingAt) target = policy.chase;
  else if (diff >= policy.leadingAt) target = home;
  return target && target !== current ? { id: 'strategy', target, side } : null;
}
