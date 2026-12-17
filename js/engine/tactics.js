// =========================================
// tactics.js : 전술 (픽앤롤 · 픽앤팝 · 오프볼 스크린 · 아이솔레이션 · 포스트업 · 백도어 컷) (v1.06, 순수 함수)
// 숫자와 효과는 data/match.json의 tactics에 있다.
// 성공 확률 계산은 probability.js, 여기서는 '누구와 하는지'와 '성공 · 실패하면 코트가 어떻게 바뀌는지'.
// =========================================
import { areaOf, setOpen, applySpot, applyClearOut, firstFree } from './movement.js';

export const TACTIC_IDS = ['pickAndRoll', 'pickAndPop', 'offBallScreen', 'isolation', 'postUp', 'backdoorCut'];

/**
 * 전술 파트너: 공 가진 선수를 빼고, pickBy 능력치 평균이 가장 높은 선수 (선수 특성 반영)
 * positions가 있으면 그 포지션(코트 위 칸 또는 주 포지션)만, minStat이 있으면 그 능력치 이상만.
 * @returns {string|null} 포지션 칸 (예: 'C'), 파트너가 필요 없으면 null, 조건에 맞는 선수가 없으면 undefined
 */
export function pickPartner(match, tactic) {
  if (!tactic.partner) return null;
  const { pickBy, positions, minStat } = tactic.partner;
  const team = match.teams[match.offense];
  let best;
  for (const [slot, member] of Object.entries(team.roster)) {
    if (slot === match.ball) continue;
    if (positions && !positions.includes(slot) && !positions.includes(member.player.positions.main)) continue;
    if (minStat && Object.entries(minStat).some(([key, min]) => member.stats[key] < min)) continue;
    const score = pickBy.reduce((sum, key) => sum + member.stats[key], 0) / pickBy.length;
    if (!best || score > best.score) best = { slot, score };
  }
  return best?.slot;
}

/** 전술 성공: 자리 · 오픈 · 공 위치가 바뀐다 (match를 직접 바꿈) */
export function applyPlaySuccess(match, rules, option) {
  const effect = rules.tactics[option.id].success;
  const partner = option.target ?? null;
  if (effect.clearOut) applyClearOut(match, rules);
  if (effect.handlerOpen !== undefined) setOpen(match, match.ball, effect.handlerOpen);
  if (partner) {
    if (effect.partnerZone === 'three') {
      if (areaOf(match, rules, partner) !== 'three') {
        const zone = firstFree(match, rules, 'three');
        if (zone) applySpot(match, partner, zone);
      }
    } else if (effect.partnerZone) {
      applySpot(match, partner, effect.partnerZone);
    }
    if (effect.partnerOpen !== undefined) setOpen(match, partner, effect.partnerOpen);
    if (effect.ballToPartner) {
      match.lastPasser = match.ball;
      match.ball = partner;
    }
  }
  match.inPaint = areaOf(match, rules, match.ball) === 'rim';
}

/**
 * 전술 실패 (match를 직접 바꿈)
 * @returns {boolean} 턴오버면 true
 */
export function applyPlayFail(match, rules, option) {
  const effect = rules.tactics[option.id].fail;
  if (effect.clearOut) applyClearOut(match, rules);
  if (effect.handlerOpen !== undefined) setOpen(match, match.ball, effect.handlerOpen);
  if (option.target && effect.partnerOpen !== undefined) setOpen(match, option.target, effect.partnerOpen);
  return Boolean(effect.turnover);
}
