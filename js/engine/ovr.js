// =========================================
// ovr.js : OVR(종합 능력치) 계산 (DOM 접근 없음, 순수 함수)
// OVR은 카드에 저장하지 않고, 능력치 + config.json의 가중치로 매번 계산한다.
// =========================================
import { getPositionFit } from './lineupRules.js';

const MIN_OVR = 1;
const MAX_OVR = 99;

/**
 * 어떤 포지션의 가중치로 계산한 OVR. (포지션 보정은 들어가지 않음)
 * @param {object} card - cards.json의 카드
 * @param {string} position - 'PG' | 'SG' | 'SF' | 'PF' | 'C'
 * @param {object} config - config.json
 */
export function getRawOvr(card, position, config) {
  const weights = config.ovrWeights[position];
  let sum = 0;
  let weightSum = 0;
  for (const [stat, weight] of Object.entries(weights)) {
    sum += (card.stats[stat] ?? 0) * weight;
    weightSum += weight;
  }
  return clamp(Math.round(sum / weightSum));
}

/** 카드 앞면에 보이는 OVR = 주 포지션 기준 OVR */
export function getCardOvr(card, player, config) {
  return getRawOvr(card, player.positions.main, config);
}

/**
 * 특정 칸에 넣었을 때의 OVR.
 * 카드 OVR(주 포지션 기준)에 포지션 보정(부 포지션 -3, 그 외 -10)을 더한다.
 * @returns {{ ovr:number, base:number, fit:'main'|'sub'|'other', penalty:number }}
 */
export function getSlotOvr(card, player, position, config) {
  const base = getCardOvr(card, player, config);
  const fit = getPositionFit(player, position);
  const penalty = config.positionPenalty[fit];
  return { ovr: clamp(base + penalty), base, fit, penalty };
}

/**
 * 라인업 평균 OVR (포지션 보정 포함). 선수가 한 명도 없으면 null.
 * @param {(cardId: string) => object} [resolveCard] - 성장이 반영된 카드를 돌려주는 함수 (v0.65)
 * @returns {number|null}
 */
export function getTeamOvr(lineup, data, resolveCard = (cardId) => data.cardsById[cardId]) {
  const values = [];
  for (const position of data.config.positions) {
    const cardId = lineup[position];
    if (!cardId) continue;
    const card = resolveCard(cardId);
    const player = data.playersById[card.playerId];
    values.push(getSlotOvr(card, player, position, data.config).ovr);
  }
  if (!values.length) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

function clamp(value) {
  return Math.max(MIN_OVR, Math.min(MAX_OVR, value));
}
