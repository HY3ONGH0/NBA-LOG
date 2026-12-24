// =========================================
// mental.js : 멘탈 (v1.4, DOM 접근 없음, 순수 함수)
//
// - Confidence(자신감): 선수마다 0~100 (시작 50). match.confidence = { home: { cardId: 58 }, away: { ... } }
//   (체력처럼 카드로 기억한다: 교체해도 자신감은 선수를 따라간다)
//   넣으면 오르고, 놓치거나 공을 빼앗기면 내려간다. 높으면 슛 · 돌파가 잘 되고, 낮으면 위축된다.
//   쿼터가 끝나면 조금씩 보통(50)으로 돌아온다.
// - Momentum(흐름 게이지): -100(원정) ~ +100(홈). match.momentum = 숫자 하나
//   득점 · 수비 성공(스틸 · 블록 · 수비 리바운드) · 덩크 · 앤드원으로 쌓이고, 공격이 끝날 때마다 조금씩 식는다.
//   흐름을 가진 팀은 슛이 잘 들어간다. 작전 타임을 부르면 상대 흐름이 크게 꺾인다.
// 숫자는 data/match.json의 mental에 있다. 이름이 apply / push / decay / drift / cut로 시작하는 함수는 match를 직접 바꾼다.
// =========================================

import { coachValue } from './coach.js';
import { traitScale, bestTeamTrait } from './personality.js';

const SHOTS = ['three', 'mid', 'layup', 'dunk'];

// ---------- Confidence ----------
/** 선수(코트 위 · 벤치)의 지금 자신감 */
export function confidenceOf(match, rules, side, member) {
  const start = rules.mental?.confidence.start ?? 50;
  if (!member) return start;
  return match.confidence?.[side]?.[member.card.cardId] ?? start;
}

/** 자신감 구간 { min, label, bonus, tone } */
export function confidenceTier(rules, value) {
  const tiers = rules.mental?.confidence.tiers ?? [];
  return tiers.find((tier) => value >= tier.min) ?? tiers[tiers.length - 1] ?? { label: '보통', bonus: 0, tone: 'mid' };
}

/** 경기 시작 자신감 (두 팀 코트 위 · 벤치 모두) */
export function createConfidence(teams, rules) {
  const start = rules.mental?.confidence.start ?? 50;
  const result = {};
  for (const side of ['home', 'away']) {
    result[side] = {};
    for (const member of [...Object.values(teams[side].roster), ...(teams[side].bench ?? [])]) result[side][member.card.cardId] = start;
  }
  return result;
}

/** 한 선수의 자신감을 바꾼다 (0~100) */
export function applyConfidence(match, rules, side, member, amount) {
  if (!rules.mental || !member || !amount) return;
  if (amount < 0) amount *= traitScale(member, rules, 'confidenceLoss'); // 침착: 덜 떨어진다 (v1.5)
  else amount *= coachValue(match, rules, side, 'confidenceGain', 1); // 필 잭슨: 더 잘 오른다 (v1.7)
  const sideConfidence = { ...(match.confidence?.[side] ?? {}) };
  const now = sideConfidence[member.card.cardId] ?? rules.mental.confidence.start;
  sideConfidence[member.card.cardId] = Math.round(clamp(now + amount, 0, 100) * 10) / 10;
  match.confidence = { ...(match.confidence ?? {}), [side]: sideConfidence };
}

/** 쿼터가 끝나면 모두 보통(50) 쪽으로 조금 돌아온다 */
export function driftConfidence(match, rules) {
  const c = rules.mental?.confidence;
  if (!c || !match.confidence) return;
  const next = {};
  for (const side of ['home', 'away']) {
    next[side] = {};
    for (const [cardId, value] of Object.entries(match.confidence[side] ?? {})) {
      next[side][cardId] = Math.round((value + (c.start - value) * c.periodDrift) * 10) / 10;
    }
  }
  match.confidence = next;
}

// ---------- Momentum ----------
/** 흐름 게이지 (홈 기준 -100 ~ +100) */
export function momentumValue(match) {
  return match.momentum ?? 0;
}

/** side 팀 쪽으로 기운 흐름 (0 ~ 100) */
export function momentumFor(match, side) {
  const value = momentumValue(match);
  return Math.max(0, side === 'home' ? value : -value);
}

/** side 팀의 흐름 단계 { at, bonus, label, level, value } (없으면 null) */
export function momentumTier(match, rules, side) {
  const m = rules.mental?.momentum;
  if (!m) return null;
  const value = momentumFor(match, side);
  let found = null;
  for (const tier of m.tiers) if (value >= tier.at) found = tier;
  return found ? { ...found, level: m.tiers.indexOf(found) + 1, value: Math.round(value) } : null;
}

/** side 팀 쪽으로 흐름을 민다 */
export function pushMomentum(match, rules, side, amount) {
  if (!rules.mental || !amount) return;
  // 리더 (v1.5): 상대 팀 코트에 리더가 있으면 그 팀에서 멀어지는 흐름이 줄어든다
  const guard = bestTeamTrait(match, rules, side === 'home' ? 'away' : 'home', 'momentumGuard');
  if (guard) amount *= 1 - guard.trait.momentumGuard;
  const signed = side === 'home' ? amount : -amount;
  match.momentum = Math.round(clamp(momentumValue(match) + signed, -100, 100) * 10) / 10;
}

/** 공격이 끝날 때마다 흐름이 조금씩 식는다 */
export function decayMomentum(match, rules) {
  if (!rules.mental || !match.momentum) return;
  match.momentum = Math.round(match.momentum * rules.mental.momentum.decay * 10) / 10;
}

/** 작전 타임: side 팀이 부르면 상대 쪽 흐름이 꺾인다. 꺾인 양을 돌려준다 */
export function cutMomentum(match, rules, side) {
  if (!rules.mental) return 0;
  const against = momentumFor(match, side === 'home' ? 'away' : 'home');
  if (!against) return 0;
  const keep = against * rules.mental.momentum.timeoutKeep;
  match.momentum = Math.round((side === 'home' ? -keep : keep) * 10) / 10;
  return Math.round(against - keep);
}

// ---------- 경기 사건 → 멘탈 ----------
/**
 * 기록(addLog)에 남는 사건마다 자신감 · 흐름을 바꾼다 (matchClock.addLog가 부른다)
 * @param {Object} entry - { side: 공격 팀, event: { kind, actor, success, ... } }
 */
export function applyMentalEvent(match, rules, entry) {
  const m = rules.mental;
  const event = entry.event;
  if (!m || !event) return;
  const gain = m.confidence.gain;
  const mo = m.momentum;
  const off = entry.side;
  const def = off === 'home' ? 'away' : 'home';
  const offMember = (slot) => (slot ? match.teams[off].roster[slot] : null);
  const defMember = (slot) => (slot ? match.teams[def].roster[slot] : null);
  switch (event.kind) {
    case 'shot':
      if (event.success) {
        applyConfidence(match, rules, off, offMember(event.actor), event.action === 'three' ? gain.threeMake : gain.make);
        applyConfidence(match, rules, off, offMember(event.assist), gain.assist);
        pushMomentum(match, rules, off, event.points * mo.pointGain + (event.action === 'dunk' ? mo.dunkGain : 0));
      } else {
        applyConfidence(match, rules, off, offMember(event.actor), gain.miss);
      }
      break;
    case 'andOne':
      if (event.success) {
        applyConfidence(match, rules, off, offMember(event.actor), gain.andOne);
        pushMomentum(match, rules, off, mo.pointGain + mo.andOneGain);
      }
      break;
    case 'pass':
    case 'drive':
    case 'play': {
      // 공을 빼앗겼다 (패스 실패 · 돌파 실패 · 전술 실패 턴오버)
      const turnover = event.kind === 'play' ? event.turnover : event.success === false;
      if (!turnover) break;
      const loser = event.kind === 'play' ? event.partner ?? event.actor : event.actor;
      const stealer = event.kind === 'pass' ? event.target : loser;
      applyConfidence(match, rules, off, offMember(loser), gain.turnover);
      applyConfidence(match, rules, def, defMember(stealer), gain.steal);
      pushMomentum(match, rules, def, mo.stopGain);
      break;
    }
    case 'block':
      applyConfidence(match, rules, event.side, match.teams[event.side].roster[event.actor], gain.block);
      pushMomentum(match, rules, event.side, mo.blockGain);
      break;
    case 'rebound':
      if (event.offensive) applyConfidence(match, rules, event.side, match.teams[event.side].roster[event.actor], gain.offensiveRebound);
      else pushMomentum(match, rules, event.side, mo.stopGain);
      break;
    default:
      break;
  }
}

/**
 * 팀 자신감 스킬 (The King): 이번에 스킬을 쓴 선수의 코트 위 팀원 자신감이 오른다
 * @returns {number} 오른 양 (없으면 0)
 */
export function applySkillConfidence(match, rules, side, slot, skill, clutch = false) {
  const effect = (skill.effects ?? []).find((e) => e.type === 'confidence');
  if (!effect || !rules.mental) return 0;
  const value = effect.value * (clutch && effect.clutchScale ? effect.clutchScale : 1);
  for (const [other, member] of Object.entries(match.teams[side].roster)) {
    if (other !== slot) applyConfidence(match, rules, side, member, value);
  }
  return value;
}

/**
 * 흐름 스킬 (v1.5 Legacy: The King · Showtime): 쓰는 순간 우리 팀 쪽으로 흐름을 민다
 * @returns {number} 민 양 (없으면 0)
 */
export function applySkillMomentum(match, rules, side, skill) {
  const effect = (skill.effects ?? []).find((e) => e.type === 'momentum');
  if (!effect || !rules.mental) return 0;
  pushMomentum(match, rules, side, effect.value);
  return effect.value;
}

// ---------- 확률 보정 ----------
/**
 * 자신감 · 흐름 보정 (probability.js가 부른다). 슛 · 돌파 · 전술에만 (전술은 playShare만큼)
 * @returns {{kind:string, label:string, value:number}[]}
 */
export function mentalModifiers(match, rules, id, isPlay = false) {
  const m = rules.mental;
  if (!m || id === 'pass') return [];
  const side = match.offense;
  const modifiers = [];
  const member = match.teams[side].roster[match.ball];
  const value = confidenceOf(match, rules, side, member);
  const tier = confidenceTier(rules, value);
  if (tier.bonus) {
    const bonus = round1(tier.bonus * (isPlay ? m.confidence.playShare : 1));
    modifiers.push({ kind: 'confidence', label: `자신감 ${Math.round(value)} ${tier.label}`, value: bonus });
  }
  const momentum = momentumTier(match, rules, side);
  if (momentum && !isPlay && SHOTS.includes(id)) {
    modifiers.push({ kind: 'flow', label: `${momentum.label} (흐름 ${momentum.value})`, value: momentum.bonus });
  }
  return modifiers;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
