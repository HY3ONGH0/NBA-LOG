// =========================================
// ai.js : 상대 AI (v0.9, DOM 접근 없음, 순수 함수)
//
// 1) 행동마다 기대 득점을 계산한다.
//    슛 = 확률 x 점수 / 패스 · 돌파 · 전술 = 성공 확률 x (그다음에 할 수 있는 가장 좋은 행동의 기대 득점)
//    (lookahead만큼 앞을 내다본다. 확률은 사람에게 보이는 것과 같은 probability.js 값)
// 2) 팀 성향(style)의 가중치를 곱한다. 예: 3점 위주 팀은 3점슛 x1.45
// 3) 실력(skill) 확률로 가장 점수가 높은 행동을 고르고, 아니면 점수 비율대로 무작위로 고른다.
// 무작위는 rng.js 시드 난수라서 같은 시드면 AI도 같은 선택을 한다.
// =========================================
import { chooseAiStrategy } from './strategy.js';
import { createRng, hashSeed } from '../core/rng.js';
import { getActionOptions } from './probability.js';
import { takeAction } from './match.js';
import { projectSuccess } from './possession.js';
import { schemeIds, findStar, applySchemeShift } from './defense.js';
import { canCallTimeout, isClutch } from './flow.js';
import { activeSkillOptions } from './activeSkills.js';
import { areaOf } from './movement.js';
import { chooseAiSubs } from './bench.js';
import { momentumFor } from './mental.js';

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
  // 성공하면 코트가 어떻게 바뀌는지 (자리 · 오픈 · 공 위치, v1.06)
  const next = projectSuccess(match, rules, option);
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

/**
 * AI 수비 작전 (v1.07): 작전마다 상대가 할 수 있는 가장 좋은 행동의 기대 득점을 계산하고, 가장 낮은 작전을 고른다.
 * 실력(skill)이 낮으면 가끔 덜 좋은 작전을 고른다.
 */
export function chooseAiDefense(match, rules, profile = {}) {
  const skill = profile.skill ?? 0.5;
  const scored = evaluateDefenses(match, rules).sort((a, b) => a.value - b.value);
  const rng = createRng(hashSeed(match.seed, 'aiDefense', match.possessionNo));
  // 거의 비슷하게 좋은 작전이 여럿이면 그중에서 고른다 (매번 같은 수비만 하지 않게)
  const near = scored.filter((item) => item.value <= scored[0].value * rules.ai.defenseNearBest);
  if (rng.next() < skill) return rng.pick(near).id;
  return rng.pick(scored.slice(0, 3)).id;
}

/**
 * 수비 작전마다 '상대가 가장 잘하면 몇 점을 기대할 수 있나' (예상 실점, 작전 순서 그대로)
 * 화면의 수비 작전 버튼에도 같은 값을 보여 준다.
 */
export function evaluateDefenses(match, rules) {
  const style = rules.ai.styles.balanced;
  return schemeIds(rules).map((id) => {
    // 작전을 고르면 코트가 어떻게 바뀔지 어림잡아 본다 (실제 판정과 다른 주사위)
    const trial = { ...match, scheme: id, spots: { ...match.spots }, open: { ...match.open } };
    applySchemeShift(trial, rules, createRng(hashSeed(match.seed, 'aiDefenseGuess', match.possessionNo, id)));
    const best = Math.max(0, ...scoreOptions(trial, rules, style).map((item) => item.value));
    return { id, value: best };
  });
}

/** AI 작전 타임: 상대가 크게 몰아치고 있으면 흐름을 끊는다 (v1.4: 흐름 게이지 기준) */
export function wantsTimeout(match, rules, side) {
  if (!canCallTimeout(match, rules, side)) return false;
  if (rules.mental) return momentumFor(match, side === 'home' ? 'away' : 'home') >= rules.mental.momentum.aiTimeoutAt;
  const run = match.run;
  return Boolean(run?.side) && run.side !== side && run.points >= rules.flow.aiTimeoutRun;
}

/**
 * 공격이 시작될 때 AI 팀이 정할 것: 작전 타임, 전략(v1.6), 교체(v1.3), 액티브 스킬, 수비 작전 (v1.07)
 * @param {string[]} aiSides - AI가 맡은 팀 ('home' · 'away')
 * @param {string[]} [subSides] - AI가 교체를 해 줄 팀 (기본: aiSides. 화면에서 '자동 교체'를 켜면 내 팀도)
 */
export function prepareAiTurn(match, rules, aiSides = ['home', 'away'], subSides = aiSides) {
  const steps = [];
  let current = match;
  const push = (choice) => {
    const before = current;
    const start = current.log.length;
    current = takeAction(current, choice, rules);
    steps.push({ before, after: current, entries: current.log.slice(start) });
  };
  if (current.finished || current.actionsUsed > 0) return { match: current, steps };
  const defense = current.offense === 'home' ? 'away' : 'home';
  for (const side of [current.offense, defense]) {
    if (aiSides.includes(side) && wantsTimeout(current, rules, side)) push({ id: 'timeout', target: side });
  }
  // 전략 변경 (v1.6): 4쿼터에 많이 지고 있으면 런앤건
  for (const side of [current.offense, defense]) {
    const choice = aiSides.includes(side) ? chooseAiStrategy(current, rules, side) : null;
    if (choice) push(choice);
  }
  // 교체 (v1.3): 지친 선수는 쉬게, 쉬던 좋은 선수는 다시 코트로
  for (const side of [current.offense, defense]) {
    if (!subSides.includes(side)) continue;
    for (const choice of chooseAiSubs(current, rules, side)) push(choice);
  }
  // 액티브 스킬 (v1.1): 공격 시작 때 쓰는 스킬 (수비 팀은 수비 작전보다 먼저)
  for (const side of [current.offense, defense]) {
    if (!aiSides.includes(side)) continue;
    const choice = chooseAiSkill(current, rules, side);
    if (choice) push(choice);
  }
  if (!current.scheme && aiSides.includes(defense)) {
    push({ id: 'defense', target: chooseAiDefense(current, rules, getAiProfile(current.teams[defense], rules)) });
  }
  return { match: current, steps };
}

/**
 * AI 액티브 스킬 (v1.1): 지금 쓸 수 있는 스킬이 있으면 클러치 타임엔 항상, 아니면 정해진 쿼터부터 가끔 쓴다.
 * 공을 잡아야 쓰는 스킬(Step-Back)은 점프슛을 던질 수 있는 자리(3점 · 미드)에서만.
 * @returns {{ id:'skill', target:string, side:string, slot:string }|null}
 */
export function chooseAiSkill(match, rules, side, onlyWithBall = false) {
  const policy = rules.ai.skillUse;
  if (!policy) return null;
  // Legacy(v1.5)를 먼저 본다: 클러치 타임에만, 경기당 1번이라 기회가 적다
  const options = activeSkillOptions(match, rules, side).sort((x, y) => Number(Boolean(y.skill.legacy)) - Number(Boolean(x.skill.legacy)));
  for (const option of options) {
    if (!option.usable || (onlyWithBall && !option.skill.withBall)) continue;
    if (option.skill.withBall && !['three', 'mid'].includes(areaOf(match, rules, option.slot))) continue;
    const rng = createRng(hashSeed(match.seed, 'aiSkill', match.possessionNo, match.actionNo, option.slot, option.skill.skillId));
    const want = isClutch(match, rules) || (match.period >= policy.minPeriod && rng.next() * 100 < policy.chance);
    if (want) return { id: 'skill', target: option.skill.skillId, side, slot: option.slot };
  }
  return null;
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
 * aiSides: 작전 타임 · 수비 작전을 AI가 정하는 팀 (v1.07, 화면에서는 'away'만)
 * @returns {{ match: object, steps: { before: object, after: object, entries: object[] }[] }}
 */
export function playAiPossessionSteps(match, rules, profile = getAiProfile(match.teams[match.offense], rules), aiSides = ['home', 'away'], subSides = aiSides) {
  const side = match.offense;
  const possession = match.possessionNo;
  const prepared = prepareAiTurn(match, rules, aiSides, subSides);
  const steps = [...prepared.steps];
  let current = prepared.match;
  while (!current.finished && current.offense === side && current.possessionNo === possession && steps.length < 24) {
    // 공을 잡은 선수의 액티브 스킬 (v1.1, AI가 맡은 팀만)
    const skillChoice = aiSides.includes(side) ? chooseAiSkill(current, rules, side, true) : null;
    if (skillChoice) {
      const before = current;
      current = takeAction(current, skillChoice, rules);
      steps.push({ before, after: current, entries: current.log.slice(before.log.length) });
      continue;
    }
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
