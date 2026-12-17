// =========================================
// ai.js : 상대 팀 공격 (DOM 접근 없음, 순수 함수)
// v0.7: 임시 — 할 수 있는 행동 중 하나를 무작위로 고른다. (진짜 AI는 v0.9)
// =========================================
import { createRng, hashSeed } from '../core/rng.js';
import { getActionOptions } from './probability.js';
import { takeAction } from './match.js';

/** AI가 행동 하나를 고른다. */
export function chooseAiAction(match, rules) {
  const options = getActionOptions(match, rules).filter((o) => !o.disabled);
  const rng = createRng(hashSeed(match.seed, 'ai', match.actionNo));
  const option = rng.pick(options);
  return { id: option.id, target: option.target };
}

/** 지금 공격 중인 AI 팀의 공격 한 번을 끝까지 진행한다. */
export function playAiPossession(match, rules) {
  const side = match.offense;
  let current = match;
  let guard = 0;
  while (!current.finished && current.offense === side && current.possessionNo === match.possessionNo && guard < 20) {
    current = takeAction(current, chooseAiAction(current, rules), rules);
    guard += 1;
  }
  return current;
}
