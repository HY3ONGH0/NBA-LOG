// =========================================
// ai.js : 상대 AI (v0.9, DOM 접근 없음, 순수 함수)
//
// 1) 행동마다 기대 득점을 계산한다.
//    슛 = 확률 x 점수 / 패스 · 돌파 = 성공 확률 x (그다음에 할 수 있는 가장 좋은 행동의 기대 득점)
//    (lookahead만큼 앞을 내다본다. 확률은 사람에게 보이는 것과 같은 probability.js 값)
// 2) 팀 성향(style)의 가중치를 곱한다. 예: 3점 위주 팀은 3점슛 x1.45
// 3) 실력(skill) 확률로 가장 점수가 높은 행동을 고르고, 아니면 점수 비율대로 무작위로 고른다.
// 무작위는 rng.js 시드 난수라서 같은 시드면 AI도 같은 선택을 한다.
// =========================================
import { createRng, hashSeed } from '../core/rng.js';
import { getActionOptions } from './probability.js';
import { takeAction } from './match.js';

/**
 * AI가 행동 하나를 고른다.
 * @param {object} match
 * @param {object} rules
 * @param {{ style?: string, skill?: number }} profile
 * @returns {{ id:string, target?:string, reason:string }}
 */
export function chooseAiAction(match, rules, profile = {}) {
  const ai = rules.ai;
  const style = ai.styles[profile.style] ?? ai.styles.balanced;
  const skill = profile.skill ?? 0.5;
  const scored = scoreOptions(match, rules, style);
  const rng = createRng(hashSeed(match.seed, 'ai', match.actionNo));

  scored.sort((a, b) => b.score - a.score);
  let pick = scored[0];
  if (rng.next() >= skill) {
    // 실수: 점수 비율대로 고른다 (나쁜 행동일수록 덜 고름)
    const weights = {};
    scored.forEach((item, index) => { weights[index] = Math.max(0.01, item.score); });
    pick = scored[Number(rng.weighted(weights))];
  }
  const { option } = pick;
  return { id: option.id, target: option.target, reason: `${option.label} · 기대 득점 ${pick.value.toFixed(2)}` };
}

/** 쓸 수 있는 행동마다 { option, value(기대 득점), score(성향 반영) } */
export function scoreOptions(match, rules, style) {
  const ai = rules.ai;
  const team = match.teams[match.offense];
  const star = style.starBonus ? findStar(team) : null;
  return getActionOptions(match, rules)
    .filter((option) => !option.disabled)
    .map((option) => {
      const value = optionValue(match, rules, option, ai.lookahead);
      let weight = style.weights[option.id] ?? 1;
      // 에이스 위주: 에이스가 직접 슛하면 가산 (에이스에게 가는 패스는 앞을 내다보는 계산에 이미 들어감)
      if (star && option.kind === 'shot' && match.ball === star) {
        weight *= style.starBonus;
      }
      return { option, value, score: value * weight };
    });
}

/** 행동 하나의 기대 득점 */
function optionValue(match, rules, option, depth) {
  const p = option.prob / 100;
  if (option.kind === 'shot') return p * option.points;
  if (depth <= 0) return 0;
  const next = option.kind === 'pass'
    ? { ...match, ball: option.target, lastPasser: match.ball, actionsUsed: match.actionsUsed + 1, inPaint: false }
    : { ...match, inPaint: true, lastPasser: null, actionsUsed: match.actionsUsed + 1 };
  return p * bestValue(next, rules, depth - 1);
}

function bestValue(match, rules, depth) {
  let best = 0;
  for (const option of getActionOptions(match, rules)) {
    if (option.disabled) continue;
    if (option.kind !== 'shot' && depth <= 0) continue;
    best = Math.max(best, optionValue(match, rules, option, depth));
  }
  return best;
}

/** 팀에서 능력치 합이 가장 높은 선수의 포지션 */
function findStar(team) {
  let best = null;
  for (const [slot, member] of Object.entries(team.roster)) {
    const total = Object.values(member.stats).reduce((a, b) => a + b, 0);
    if (!best || total > best.total) best = { slot, total };
  }
  return best.slot;
}

/** 팀 정보로 AI 성향을 만든다 */
export function getAiProfile(team, rules) {
  return {
    style: team.style ?? 'balanced',
    skill: rules.ai.skillByDifficulty[String(team.difficulty)] ?? 0.5
  };
}

/**
 * 지금 공격 중인 팀의 공격 한 번을 끝까지 AI로 진행하고, 행동 하나하나를 단계로 남긴다. (v1.05)
 * 화면은 steps로 행동마다 애니메이션을 보여 준다.
 * @returns {{ match: object, steps: { before: object, after: object, entries: object[] }[] }}
 */
export function playAiPossessionSteps(match, rules, profile = getAiProfile(match.teams[match.offense], rules)) {
  const side = match.offense;
  const possession = match.possessionNo;
  const steps = [];
  let current = match;
  while (!current.finished && current.offense === side && current.possessionNo === possession && steps.length < 20) {
    const before = current;
    const start = current.log.length;
    const choice = chooseAiAction(current, rules, profile);
    current = takeAction(current, choice, rules);
    // 방금 생긴 기록 첫 줄에 AI가 왜 그 행동을 골랐는지 붙인다 (화면 표시용)
    if (current.log[start]) current.log[start] = { ...current.log[start], aiReason: choice.reason };
    steps.push({ before, after: current, entries: current.log.slice(start) });
  }
  return { match: current, steps };
}

/** 지금 공격 중인 팀의 공격 한 번을 끝까지 AI로 진행한다. */
export function playAiPossession(match, rules, profile = getAiProfile(match.teams[match.offense], rules)) {
  return playAiPossessionSteps(match, rules, profile).match;
}
