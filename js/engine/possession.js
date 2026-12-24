// =========================================
// possession.js : 공격 한 번 안에서 코트가 바뀌는 규칙 (v1.06, 순수 함수)
// - 공격 시작 대형 + 첫 움직임
// - 패스 · 돌파 · 전술이 성공했을 때 자리 · 오픈 · 공 위치
// - 리바운드 · 공격 끝 (공격권 넘기기, 쿼터 · 경기 끝, 속공 확인) (v1.07에 match.js에서 옮겨 옴)
// match.js(실제 진행)와 ai.js(미리 내다보기)가 함께 쓴다.
// =========================================
import { createRng, hashSeed } from '../core/rng.js';
import { applyFormation, applySpot, setOpen, areaOf, moveOffBall } from './movement.js';
import { applyPlaySuccess } from './tactics.js';
import { applyFastBreakLayout, rollFastBreak } from './flow.js';
import { getPeriodLength, getPeriodName, addLog } from './matchClock.js';
import { clamp } from './probability.js';
import { reboundSkills, stopSurge } from './skills.js';
import { drainPossession, recoverPeriod } from './stamina.js';
import { decayMomentum, driftConfidence } from './mental.js';
import { refreshStrategyChanges } from './strategy.js';

/** 공격 시작: 기본 대형으로 서고, 공 없는 선수들이 한 번 움직인다 (v1.06) */
export function setUpPossession(match, rules) {
  // 속공이면 수비가 자리 잡기 전에 달려 나간다 (v1.07)
  if (match.fastBreak) {
    applyFastBreakLayout(match, rules);
    return;
  }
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

/** 슛 실패 후 리바운드. 공격 리바운드면 골밑에서 한 번 더 기회. */
export function resolveRebound(match, rules, rng) {
  const offense = match.offense;
  const defense = offense === 'home' ? 'away' : 'home';
  const offReb = averageStat(match.teams[offense], 'REBOUND');
  const defReb = averageStat(match.teams[defense], 'REBOUND');
  const r = rules.rebound;
  // 리바운드 스킬 (v1.1): 공격 팀 스킬은 공격 리바운드 확률 +, 수비 팀 스킬은 -
  const offSkill = reboundSkills(match, rules, offense);
  const defSkill = reboundSkills(match, rules, defense);
  const chance = clamp(r.offensiveBase + (offReb - defReb) * r.factor + offSkill.chance - defSkill.chance, r.min, r.max);
  const canOffensive = match.offensiveRebounds < r.maxOffensivePerPossession;
  const side = canOffensive && rng.next() * 100 < chance ? offense : defense;
  const slot = pickRebounder(match.teams[side], rng, (side === offense ? offSkill : defSkill).weights);
  match.box[side][slot].reb += 1;
  const name = match.teams[side].roster[slot].player.nameKo;

  if (side === offense) {
    addLog(match, rules, `${name} 공격 리바운드!`, 'info', null, { kind: 'rebound', side, actor: slot, offensive: true });
    match.ball = slot;
    applySpot(match, slot, 'rim');
    setOpen(match, slot, 0);
    match.inPaint = true;
    match.lastPasser = null;
    match.lastMove = 'rebound';
    match.actionsUsed = rules.maxActions - 1; // 한 번 더 슛할 기회
    match.offensiveRebounds += 1;
  } else {
    addLog(match, rules, `${name} 수비 리바운드`, 'info', null, { kind: 'rebound', side, actor: slot, offensive: false });
    endPossession(match, rules, { slot, rng });
  }
}

/** 리바운드를 잡을 선수: REBOUND가 높을수록 잘 잡는다 (스킬이 있으면 x배) */
function pickRebounder(team, rng, multipliers = {}) {
  const weights = {};
  for (const [slot, member] of Object.entries(team.roster)) weights[slot] = member.stats.REBOUND * (multipliers[slot] ?? 1);
  return rng.weighted(weights);
}

function averageStat(team, key) {
  const values = Object.values(team.roster).map((member) => member.stats[key]);
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * 공격이 끝나면 공격권을 넘기고, 쿼터 · 경기 끝을 확인한다
 * @param {{ slot: string, rng: object }|null} steal - 스틸 · 수비 리바운드로 끝났으면 공을 잡은 선수 (속공 확인용, v1.07)
 */
export function endPossession(match, rules, steal = null) {
  drainPossession(match, rules); // 코트 위는 지치고 벤치는 쉰다 (v1.3)
  decayMomentum(match, rules); // 흐름은 조금씩 식는다 (v1.4)
  match.possessionNo += 1;
  match.periodPossessions += 1;
  match.offense = match.offense === 'home' ? 'away' : 'home';
  match.ball = 'PG';
  match.actionsUsed = 0;
  match.inPaint = false;
  match.lastPasser = null;
  match.lastMove = null;
  match.offensiveRebounds = 0;
  match.scheme = null;
  match.fastBreak = null;
  match.activeSkills = [];  // 액티브 스킬은 쓴 공격 동안만 (v1.1)
  match.surge = null;

  if (match.periodPossessions < getPeriodLength(match, rules)) {
    const fastBreak = steal && rollFastBreak(match, rules, steal.rng, steal.slot);
    // 수비 성공(스틸 · 수비 리바운드) 뒤 기세 스킬 (v1.1, Intensity)
    const surge = steal ? stopSurge(match, rules, match.offense) : null;
    if (surge) {
      match.surge = surge;
      addLog(match, rules, `${surge.name}의 ${surge.skill}! 수비 성공으로 기세가 올라요 (이번 공격 슛 +${surge.value})`, 'info', null, { kind: 'skill', side: surge.side, actor: surge.slot, skill: surge.skill, passive: true });
    }
    setUpPossession(match, rules);
    if (fastBreak) {
      const team = match.teams[match.offense];
      addLog(match, rules, `${team.roster[match.ball].player.nameKo} 속공!`, 'info', null, { kind: 'fastBreak', actor: match.ball });
    }
    return;
  }

  // 쿼터 끝
  const tied = match.score.home === match.score.away;
  if (match.period >= rules.periods && !tied) {
    match.finished = true;
    addLog(match, rules, `경기 종료 · ${match.score.home}-${match.score.away}`, 'end', null, { kind: 'end' });
    return;
  }
  const label = getPeriodName(match, rules);
  recoverPeriod(match, rules, match.period === rules.periods / 2); // 쿼터 사이 휴식 · 하프타임 (v1.3)
  driftConfidence(match, rules); // 자신감은 보통 쪽으로 조금 돌아온다 (v1.4)
  match.period += 1;
  match.periodPossessions = 0;
  refreshStrategyChanges(match, rules, ['home', 'away'], rules.strategies?.changes.perPeriod); // 쿼터마다 전략을 바꿀 기회 (v1.6)
  // 홀수 쿼터는 홈, 짝수 쿼터는 원정이 먼저 공격
  match.offense = match.period % 2 === 1 ? 'home' : 'away';
  addLog(match, rules, `${label} 종료 · ${match.score.home}-${match.score.away}${match.period > rules.periods ? ' · 연장전!' : ''}`, 'end', null, { kind: 'period', label, overtime: match.period > rules.periods });
  setUpPossession(match, rules);
}
