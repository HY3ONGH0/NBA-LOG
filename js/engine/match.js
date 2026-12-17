// =========================================
// match.js : 경기 진행 (DOM 접근 없음, 순수 함수)
// 경기 상태를 받아 새 경기 상태를 돌려준다. (원래 상태는 바꾸지 않음)
// 무작위는 rng.js만 쓰고, 시드 + 몇 번째 공격 + 몇 번째 행동으로 정해진다.
// =========================================
import { createRng, hashSeed } from '../core/rng.js';
import { getActionOptions, clamp } from './probability.js';
import { applyFormation, applySpot, setOpen, moveOffBall, applyCollapse } from './movement.js';
import { applyPlayFail } from './tactics.js';
import { setUpPossession, applySuccess } from './possession.js';

const SIDES = ['home', 'away'];

/**
 * 새 경기를 만든다.
 * @param {{ home: object, away: object }} teams - { name, nameKo, color, trim, roster: { PG: { card, player }, ... } }
 * @param {object} rules - data/match.json
 * @param {number} seed
 */
export function createMatch(teams, rules, seed) {
  const box = {};
  for (const side of SIDES) {
    box[side] = {};
    for (const slot of Object.keys(teams[side].roster)) {
      box[side][slot] = { pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ast: 0, reb: 0, tov: 0 };
    }
  }
  const match = {
    seed,
    teams,
    period: 1,
    possessionNo: 0,       // 경기 전체에서 몇 번째 공격인지
    actionNo: 0,           // 경기 전체에서 몇 번째 행동인지 (난수 시드에 씀: 행동마다 다른 주사위)
    offensiveRebounds: 0,  // 이번 공격에서 공격 리바운드 수
    periodPossessions: 0,  // 이번 쿼터에 끝난 공격 수
    offense: 'home',
    ball: 'PG',
    actionsUsed: 0,
    inPaint: false,
    lastPasser: null,
    lastMove: null,        // 바로 전 행동: 'pass' | 'drive' | 'play' | 'rebound' (v1.06)
    spots: {},             // 공격 팀 선수의 코트 위 자리 (v1.06, movement.js)
    open: {},              // 공격 팀 선수의 오픈 정도 -1 ~ 2 (v1.06)
    score: { home: 0, away: 0 },
    box,
    log: [],
    choices: [],           // 지금까지 고른 행동 (같은 시드 + 같은 행동 = 같은 경기, replayMatch로 확인)
    lastEvent: null,
    finished: false
  };
  setUpPossession(match, rules);
  return match;
}

/** 이번 쿼터(연장)의 전체 공격 수 (두 팀 합) */
export function getPeriodLength(match, rules) {
  return 2 * (match.period > rules.periods ? rules.overtimePossessionsPerTeam : rules.possessionsPerTeamPerPeriod);
}

/** 화면용 남은 시간 (초) */
export function getClockSeconds(match, rules) {
  const total = match.period > rules.periods ? rules.overtimeSeconds : rules.periodSeconds;
  const perPossession = total / getPeriodLength(match, rules);
  const used = match.periodPossessions * perPossession + match.actionsUsed * (perPossession / (rules.maxActions + 1));
  return Math.max(0, Math.round(total - used));
}

export function getPeriodName(match, rules) {
  return match.period > rules.periods ? `OT${match.period - rules.periods}` : `Q${match.period}`;
}

/**
 * 행동 하나를 한다.
 * @param {object} match
 * @param {{ id:string, target?:string }} choice
 * @param {object} rules
 */
export function takeAction(match, choice, rules) {
  if (match.finished) return match;
  const option = getActionOptions(match, rules).find((o) => o.id === choice.id && (o.target ?? null) === (choice.target ?? null));
  if (!option || option.disabled) throw new Error(`할 수 없는 행동입니다: ${choice.id}`);

  // 행동마다 번호가 달라서, 같은 상황이 다시 와도 주사위가 똑같이 나오지 않는다
  const rng = createRng(hashSeed(match.seed, match.actionNo, option.id, option.target ?? ''));
  const roll = rng.next() * 100;
  const success = roll < option.prob;
  const moveRng = createRng(hashSeed(match.seed, match.actionNo, 'move'));
  const next = cloneMatch(match);
  // v1.05 이전에 저장된 경기 중간 상태에는 자리 정보가 없다
  if (!next.spots || !Object.keys(next.spots).length) applyFormation(next, rules);
  next.actionNo += 1;
  next.choices.push({ id: option.id, target: option.target ?? null });
  const side = next.offense;
  const team = next.teams[side];
  const name = team.roster[next.ball].player.nameKo;
  const actor = next.ball;
  const dice = { prob: option.prob, roll: Math.floor(roll) }; // 기록에 남겨 누구나 확인할 수 있게
  next.lastEvent = { option, success, ...dice, side };

  if (option.kind === 'pass') {
    if (success) {
      applySuccess(next, rules, option);
      const moved = moveOffBall(next, rules, moveRng);
      addLog(next, rules, `${name} → ${team.roster[option.target].player.nameKo} 패스`, 'info', dice, { kind: 'pass', actor, target: option.target, success: true, moved });
    } else {
      next.box[side][next.ball].tov += 1;
      addLog(next, rules, `${name} 패스 실패 · 턴오버`, 'bad', dice, { kind: 'pass', actor, target: option.target, success: false });
      endPossession(next, rules);
    }
    return next;
  }

  if (option.kind === 'drive') {
    if (success) {
      applySuccess(next, rules, option);
      const moved = moveOffBall(next, rules, moveRng);
      applyCollapse(next, rules, moveRng); // 수비가 골밑으로 몰리면 밖이 빈다
      addLog(next, rules, `${name} 돌파 성공 · 골밑 진입`, 'info', dice, { kind: 'drive', actor, success: true, moved });
    } else {
      next.box[side][next.ball].tov += 1;
      addLog(next, rules, `${name} 돌파 실패 · 공을 빼앗김`, 'bad', dice, { kind: 'drive', actor, success: false });
      endPossession(next, rules);
    }
    return next;
  }

  if (option.kind === 'play') {
    const tactic = rules.tactics[option.id];
    const partner = option.target ?? null;
    const who = partner ? `${name} · ${team.roster[partner].player.nameKo}` : name;
    const event = { kind: 'play', play: option.id, label: tactic.label, actor, partner, success, text: success ? tactic.success.text : tactic.fail.text };
    if (success) {
      applySuccess(next, rules, option);
      const moved = moveOffBall(next, rules, moveRng, [partner, actor]);
      addLog(next, rules, `${tactic.label} (${who}) · ${tactic.success.text}`, 'info', dice, { ...event, moved });
      return next;
    }
    const turnover = applyPlayFail(next, rules, option);
    addLog(next, rules, `${tactic.label} (${who}) 실패 · ${tactic.fail.text}`, 'bad', dice, { ...event, turnover });
    if (turnover) {
      next.box[side][partner ?? actor].tov += 1;
      endPossession(next, rules);
    } else {
      next.actionsUsed += 1;
      next.lastMove = 'play';
      next.lastPasser = null;
      moveOffBall(next, rules, moveRng, [actor]);
    }
    return next;
  }

  // 슛 (inPaint: 골밑에서 쏜 슛인지 — 애니메이션 시작 위치)
  const shotEvent = { kind: 'shot', action: option.id, actor, points: option.points, inPaint: match.inPaint };
  const stat = next.box[side][next.ball];
  stat.fga += 1;
  if (option.id === 'three') stat.tpa += 1;
  if (success) {
    stat.fgm += 1;
    stat.pts += option.points;
    if (option.id === 'three') stat.tpm += 1;
    next.score[side] += option.points;
    let text = `${name} ${option.label} 성공 +${option.points}`;
    if (next.lastPasser) {
      next.box[side][next.lastPasser].ast += 1;
      text += ` (${team.roster[next.lastPasser].player.nameKo} 어시스트)`;
    }
    addLog(next, rules, `${text} · ${next.score.home}-${next.score.away}`, 'good', dice, { ...shotEvent, success: true });
    endPossession(next, rules);
    return next;
  }

  addLog(next, rules, `${name} ${option.label} 실패`, 'miss', dice, { ...shotEvent, success: false });
  resolveRebound(next, rules, rng);
  return next;
}

/** 슛 실패 후 리바운드. 공격 리바운드면 골밑에서 한 번 더 기회. */
function resolveRebound(match, rules, rng) {
  const offense = match.offense;
  const defense = offense === 'home' ? 'away' : 'home';
  const offReb = averageStat(match.teams[offense], 'REBOUND');
  const defReb = averageStat(match.teams[defense], 'REBOUND');
  const r = rules.rebound;
  const chance = clamp(r.offensiveBase + (offReb - defReb) * r.factor, r.min, r.max);
  const canOffensive = match.offensiveRebounds < r.maxOffensivePerPossession;
  const side = canOffensive && rng.next() * 100 < chance ? offense : defense;
  const slot = pickRebounder(match.teams[side], rng);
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
    endPossession(match, rules);
  }
}

/** 리바운드를 잡을 선수: REBOUND가 높을수록 잘 잡는다 */
function pickRebounder(team, rng) {
  const weights = {};
  for (const [slot, member] of Object.entries(team.roster)) weights[slot] = member.stats.REBOUND;
  return rng.weighted(weights);
}

function averageStat(team, key) {
  const values = Object.values(team.roster).map((member) => member.stats[key]);
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** 공격이 끝나면 공격권을 넘기고, 쿼터 · 경기 끝을 확인한다 */
function endPossession(match, rules) {
  match.possessionNo += 1;
  match.periodPossessions += 1;
  match.offense = match.offense === 'home' ? 'away' : 'home';
  match.ball = 'PG';
  match.actionsUsed = 0;
  match.inPaint = false;
  match.lastPasser = null;
  match.lastMove = null;
  match.offensiveRebounds = 0;

  if (match.periodPossessions < getPeriodLength(match, rules)) {
    setUpPossession(match, rules);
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
  match.period += 1;
  match.periodPossessions = 0;
  // 홀수 쿼터는 홈, 짝수 쿼터는 원정이 먼저 공격
  match.offense = match.period % 2 === 1 ? 'home' : 'away';
  addLog(match, rules, `${label} 종료 · ${match.score.home}-${match.score.away}${match.period > rules.periods ? ' · 연장전!' : ''}`, 'end', null, { kind: 'period', label, overtime: match.period > rules.periods });
  setUpPossession(match, rules);
}


/**
 * 기록 한 줄. event는 화면 애니메이션용 정보 (v1.05)
 * { kind: 'pass'|'drive'|'shot'|'rebound'|'period'|'end', actor?, target?, success?, ... }
 */
function addLog(match, rules, text, tone, dice = null, event = null) {
  match.log.push({
    period: getPeriodName(match, rules),
    clock: formatClock(getClockSeconds(match, rules)),
    side: match.offense,
    text,
    tone,
    ...(dice ? { prob: dice.prob, roll: dice.roll } : {}),
    ...(event ? { event } : {})
  });
}

/**
 * 같은 시드에서 같은 행동들을 다시 해 본다. (v0.8 같은 시드 = 같은 결과 확인용)
 * @returns {object} 다시 해 본 경기
 */
export function replayMatch(teams, rules, seed, choices) {
  let match = createMatch(teams, rules, seed);
  for (const choice of choices) match = takeAction(match, choice, rules);
  return match;
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function cloneMatch(match) {
  const copy = {
    ...match,
    score: { ...match.score },
    box: { home: cloneBox(match.box.home), away: cloneBox(match.box.away) },
    log: [...match.log],
    choices: [...match.choices]
  };
  return copy;
}

function cloneBox(box) {
  const copy = {};
  for (const [slot, stat] of Object.entries(box)) copy[slot] = { ...stat };
  return copy;
}
