// =========================================
// possession.js : 공격 한 번 안에서 코트가 바뀌는 규칙 (v1.06, 순수 함수)
// - 공격 시작 대형 + 첫 움직임
// - 패스 · 돌파 · 전술이 성공했을 때 자리 · 오픈 · 공 위치
// match.js(실제 진행)와 ai.js(미리 내다보기)가 함께 쓴다.
// =========================================
import { createRng, hashSeed } from '../core/rng.js';
import { applyFormation, applySpot, setOpen, areaOf, moveOffBall } from './movement.js';
import { applyPlaySuccess } from './tactics.js';

/** 공격 시작: 기본 대형으로 서고, 공 없는 선수들이 한 번 움직인다 (v1.06) */
export function setUpPossession(match, rules) {
  applyFormation(match, rules);
  moveOffBall(match, rules, createRng(hashSeed(match.seed, match.possessionNo, 'setup')));
}

/**
 * 행동이 성공했을 때 코트가 어떻게 바뀌는지 (무작위 없음, match를 직접 바꿈) (v1.06)
 * AI가 '이 행동이 성공하면 다음에 뭘 할 수 있나'를 계산할 때도 같은 함수를 쓴다.
 */
export function applySuccess(match, rules, option) {
  match.actionsUsed += 1;
  if (option.kind === 'pass') {
    setOpen(match, match.ball, 0);
    match.lastPasser = match.ball;
    match.ball = option.target;
    match.inPaint = areaOf(match, rules, match.ball) === 'rim';
    match.lastMove = 'pass';
  } else if (option.kind === 'drive') {
    applySpot(match, match.ball, 'rim');
    setOpen(match, match.ball, 0);
    match.inPaint = true;
    match.lastPasser = null;
    match.lastMove = 'drive';
  } else if (option.kind === 'play') {
    match.lastPasser = null;
    applyPlaySuccess(match, rules, option);
    match.lastMove = 'play';
  }
}

/** 행동이 성공하면 어떻게 되는지 미리 본다 (원래 상태는 그대로) */
export function projectSuccess(match, rules, option) {
  const next = { ...match, spots: { ...match.spots }, open: { ...match.open } };
  applySuccess(next, rules, option);
  return next;
}
