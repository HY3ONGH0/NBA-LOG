// =========================================
// match.js : 경기 진행 (DOM 접근 없음, 순수 함수)
// 경기 상태를 받아 새 경기 상태를 돌려준다. (원래 상태는 바꾸지 않음)
// 무작위는 rng.js만 쓰고, 시드 + 몇 번째 공격 + 몇 번째 행동으로 정해진다.
// =========================================
import { createRng, hashSeed } from '../core/rng.js';
import { getActionOptions, clamp } from './probability.js';
import { applyFormation, moveOffBall, applyCollapse } from './movement.js';
import { applyPlayFail } from './tactics.js';
import { applySuccess, resolveRebound, endPossession, setUpPossession } from './possession.js';
import { addLog } from './matchClock.js';
import { recordScore, recordShot, isHot, isCold, rollAndOne, rollBlock, isLastPossession } from './flow.js';
import { blockSkills, finishSkills } from './skills.js';
import { findSynergies } from './synergy.js';
import { createStamina, drainAction } from './stamina.js';
import { createConfidence } from './mental.js';
import { emptyLine } from './bench.js';
import { takeSpecial, cloneMatch, SPECIAL_IDS } from './specialActions.js';
import { createStrategy } from './strategy.js';

// 화면 코드가 예전처럼 match.js에서 가져다 쓸 수 있게
export { getPeriodLength, getClockSeconds, getPeriodName, formatClock } from './matchClock.js';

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
    for (const slot of Object.keys(teams[side].roster)) box[side][slot] = emptyLine();
  }
  const match = {
    seed,
    teams,
    startTeams: teams,     // 경기 시작 때 팀 (교체로 teams가 바뀌어도 그대로: 같은 시드로 다시 할 때, v1.3)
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
    scheme: null,          // 이번 공격의 수비 작전 (v1.07, defense.js)
    run: { side: null, points: 0 }, // 연속 득점 (흐름, v1.07 flow.js)
    streaks: {},           // 선수별 연속 슛 성공 (핫핸드)
    timeouts: { home: rules.flow.timeouts, away: rules.flow.timeouts },
    fastBreak: null,       // 속공이면 { slot }
    activeSkills: [],      // 이번 공격에 켠 액티브 스킬 [{ side, slot, skillId }] (v1.1 skills.js)
    skillUses: {},         // 액티브 스킬을 쓴 횟수 { home: { 'PG:step_back': 1 } }
    surge: null,           // 수비 성공 뒤 기세 스킬 (Intensity)
    // 시너지 · 팀 케미 (v1.2 synergy.js): 경기 내내 같은 다섯 명이라 처음에 한 번만 찾는다
    synergies: {
      home: findSynergies(teams.home.roster, rules.synergies, rules.franchises),
      away: findSynergies(teams.away.roster, rules.synergies, rules.franchises)
    },
    // 체력 · 벤치 (v1.3 stamina.js · bench.js): 체력은 카드별, 벤치 기록은 벤치 순서대로
    stamina: createStamina(teams, rules),
    confidence: createConfidence(teams, rules), // 선수별 자신감 (v1.4 mental.js)
    momentum: 0,           // 흐름 게이지: +면 홈, -면 원정 (v1.4)
    // 팀 공격 전략 { home, away } · 남은 변경 기회 { home, away } (v1.6 strategy.js)
    ...createStrategy(teams, rules),
    benchBox: { home: (teams.home.bench ?? []).map(() => emptyLine()), away: (teams.away.bench ?? []).map(() => emptyLine()) },
    played: { home: Object.values(teams.home.roster).map((m) => m.card.cardId), away: Object.values(teams.away.roster).map((m) => m.card.cardId) },
    starters: { home: startersOf(teams.home), away: startersOf(teams.away) }, // 칸별 처음 주전 (AI가 쉬던 주전을 다시 넣을 때)
    score: { home: 0, away: 0 },
    box,
    log: [],
    choices: [],           // 지금까지 고른 행동 (같은 시드 + 같은 행동 = 같은 경기, replayMatch로 확인)
    lastEvent: null,
    finished: false
  };
  setUpPossession(match, rules);
  for (const side of SIDES) {
    const names = match.synergies[side].map((syn) => syn.name);
    if (names.length) addLog(match, rules, `${teams[side].nameKo ?? teams[side].name} 시너지: ${names.join(' · ')}`, 'info', null, { kind: 'synergy', side, names });
  }
  return match;
}

/**
 * 행동 하나를 한다.
 * @param {object} match
 * @param {{ id:string, target?:string }} choice
 * @param {object} rules
 */
export function takeAction(match, choice, rules) {
  if (match.finished) return match;
  if (SPECIAL_IDS.includes(choice.id)) return takeSpecial(match, choice, rules);
  const option = getActionOptions(match, rules).find((o) => o.id === choice.id && (o.target ?? null) === (choice.target ?? null));
  if (!option || option.disabled) throw new Error(`할 수 없는 행동입니다: ${choice.id}`);

  // 행동마다 번호가 달라서, 같은 상황이 다시 와도 주사위가 똑같이 나오지 않는다
  const rng = createRng(hashSeed(match.seed, match.actionNo, option.id, option.target ?? ''));
  const roll = rng.next() * 100;
  // 슛 미터 (v1.07): 타이밍 보정을 더한 확률로 판정한다 (기록에도 이 확률이 남는다)
  const timing = option.kind === 'shot' ? rules.shotMeter[choice.timing] ?? null : null;
  const prob = timing?.bonus ? Math.round(clamp(option.prob + timing.bonus, rules.probability.min, rules.probability.max)) : option.prob;
  const success = roll < prob;
  const moveRng = createRng(hashSeed(match.seed, match.actionNo, 'move'));
  const next = cloneMatch(match);
  // v1.05 이전에 저장된 경기 중간 상태에는 자리 정보가 없다
  if (!next.spots || !Object.keys(next.spots).length) applyFormation(next, rules);
  next.actionNo += 1;
  next.fastBreak = null; // 속공 보정은 공격 첫 행동에만
  next.choices.push({ id: option.id, target: option.target ?? null, ...(timing ? { timing: choice.timing } : {}) });
  const defSide = side_of(next.offense);
  const side = next.offense;
  const team = next.teams[side];
  const name = team.roster[next.ball].player.nameKo;
  const actor = next.ball;
  drainAction(next, rules, side, actor, option.id, option.kind === 'play'); // 행동하면 지친다 (v1.3)
  const dice = { prob, roll: Math.floor(roll) }; // 기록에 남겨 누구나 확인할 수 있게
  next.lastEvent = { option, success, ...dice, side };
  // 이번 행동에 힘을 보탠 스킬 이름 (화면 연출 · 기록용, v1.1)
  const skills = [...new Set(option.breakdown.filter((m) => (m.kind === 'skill' || m.kind === 'synergy') && m.value > 0).map((m) => `${m.icon ?? '✦'} ${m.skill}`))];
  const skillText = skills.length ? ` [${skills.join(' · ')}]` : '';
  const withSkills = (event) => (skills.length ? { ...event, skills } : event);

  if (option.kind === 'pass') {
    if (success) {
      applySuccess(next, rules, option);
      next.lastPassFast = Boolean(match.fastBreak); // 속공 중 패스였나 (Showtime)
      const moved = moveOffBall(next, rules, moveRng);
      addLog(next, rules, `${name} → ${team.roster[option.target].player.nameKo} 패스${skillText}`, 'info', dice, withSkills({ kind: 'pass', actor, target: option.target, success: true, moved }));
    } else {
      next.box[side][next.ball].tov += 1;
      addStat(next.box[defSide], option.target, 'stl');
      addLog(next, rules, `${name} 패스 실패 · 턴오버`, 'bad', dice, { kind: 'pass', actor, target: option.target, success: false });
      endPossession(next, rules, { slot: option.target, rng });
    }
    return next;
  }

  if (option.kind === 'drive') {
    if (success) {
      applySuccess(next, rules, option);
      const moved = moveOffBall(next, rules, moveRng);
      applyCollapse(next, rules, moveRng); // 수비가 골밑으로 몰리면 밖이 빈다
      addLog(next, rules, `${name} 돌파 성공 · 골밑 진입${skillText}`, 'info', dice, withSkills({ kind: 'drive', actor, success: true, moved }));
    } else {
      next.box[side][next.ball].tov += 1;
      addStat(next.box[defSide], actor, 'stl');
      addLog(next, rules, `${name} 돌파 실패 · 공을 빼앗김`, 'bad', dice, { kind: 'drive', actor, success: false });
      endPossession(next, rules, { slot: actor, rng });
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
      addLog(next, rules, `${tactic.label} (${who}) · ${tactic.success.text}${skillText}`, 'info', dice, withSkills({ ...event, moved }));
      return next;
    }
    const turnover = applyPlayFail(next, rules, option);
    addLog(next, rules, `${tactic.label} (${who}) 실패 · ${tactic.fail.text}`, 'bad', dice, { ...event, turnover });
    if (turnover) {
      next.box[side][partner ?? actor].tov += 1;
      addStat(next.box[defSide], partner ?? actor, 'stl');
      endPossession(next, rules, { slot: partner ?? actor, rng });
    } else {
      next.actionsUsed += 1;
      next.lastMove = 'play';
      next.lastPasser = null;
      moveOffBall(next, rules, moveRng, [actor]);
    }
    return next;
  }

  // 슛 (inPaint: 골밑에서 쏜 슛인지 — 애니메이션 시작 위치)
  const shotEvent = withSkills({ kind: 'shot', action: option.id, actor, points: option.points, inPaint: match.inPaint });
  const stat = next.box[side][next.ball];
  stat.fga += 1;
  if (option.id === 'three') stat.tpa += 1;
  const timingText = timing?.bonus ? ` (${timing.label} ${timing.bonus > 0 ? '+' : ''}${timing.bonus})` : '';
  if (timing) shotEvent.timing = choice.timing;
  if (success) {
    stat.fgm += 1;
    stat.pts += option.points;
    if (option.id === 'three') stat.tpm += 1;
    next.score[side] += option.points;
    recordScore(next, side, option.points);
    recordShot(next, side, actor, true);
    let text = `${name} ${option.label} 성공 +${option.points}${timingText}${skillText}`;
    if (next.lastPasser) {
      next.box[side][next.lastPasser].ast += 1;
      text += ` (${team.roster[next.lastPasser].player.nameKo} 어시스트)`;
    }
    // 버저비터: 쿼터 마지막 공격에서 넣은 슛 / 핫핸드: 이번 슛으로 연속 성공이 쌓였다
    const extra = { buzzer: isLastPossession(next, rules), hot: isHot(next, rules, side, actor) };
    addLog(next, rules, `${text} · ${next.score.home}-${next.score.away}`, 'good', dice, { ...shotEvent, success: true, assist: next.lastPasser ?? null, ...extra });
    const andOne = option.id === 'layup' || option.id === 'dunk' ? rollAndOne(next, rules, rng, actor, finishSkills(match, rules, actor)) : null;
    if (andOne) {
      if (andOne.made) {
        stat.pts += 1;
        next.score[side] += 1;
        recordScore(next, side, 1);
      }
      addLog(next, rules, `${name} 앤드원! 자유투 ${andOne.made ? `성공 +1 · ${next.score.home}-${next.score.away}` : '실패'}`, andOne.made ? 'good' : 'miss', andOne, { kind: 'andOne', actor, success: andOne.made });
    }
    endPossession(next, rules);
    return next;
  }

  recordShot(next, side, actor, false);
  const cold = isCold(next, rules, side, actor); // 콜드핸드 (v1.4): 이번 실패로 연속 실패가 쌓였다
  addLog(next, rules, `${name} ${option.label} 실패${timingText}${skillText}`, 'miss', dice, { ...shotEvent, success: false, cold });
  const blockExtra = blockSkills(match, rules, option.id); // 블록 스킬 (v1.1): 속공이었는지는 행동 전 상태로 본다
  const blocker = rollBlock(next, rules, rng, option.id, blockExtra);
  if (blocker) {
    addStat(next.box[defSide], blocker, 'blk');
    const blockSkill = blockExtra.bonus[blocker]?.skill;
    addLog(next, rules, `${next.teams[defSide].roster[blocker].player.nameKo} 블록!${blockSkill ? ` [${blockSkill}]` : ''}`, 'bad', null, { kind: 'block', side: defSide, actor: blocker, shooter: actor, ...(blockSkill ? { skills: [blockSkill] } : {}) });
  }
  resolveRebound(next, rules, rng);
  return next;
}

function startersOf(team) {
  return Object.fromEntries(Object.entries(team.roster).map(([slot, member]) => [slot, member.card.cardId]));
}

function side_of(side) {
  return side === 'home' ? 'away' : 'home';
}

/** 예전(v1.06) 경기 상태에는 스틸 · 블록 칸이 없다 */
function addStat(box, slot, key) {
  box[slot][key] = (box[slot][key] ?? 0) + 1;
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
