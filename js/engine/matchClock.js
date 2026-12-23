// =========================================
// matchClock.js : 경기 시간 · 쿼터 이름 · 기록 한 줄 (DOM 접근 없음, 순수 함수)
// match.js에서 나눠 왔다. (v1.07)
// =========================================
import { applyMentalEvent } from './mental.js';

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

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

/**
 * 기록 한 줄. event는 화면 애니메이션용 정보 (v1.05)
 * { kind: 'pass'|'drive'|'shot'|'rebound'|'period'|'end'|'play'|'block'|'andOne'|'fastBreak'|'timeout'|'scheme', ... }
 */
export function addLog(match, rules, text, tone, dice = null, event = null) {
  match.log.push({
    period: getPeriodName(match, rules),
    clock: formatClock(getClockSeconds(match, rules)),
    side: match.offense,
    text,
    tone,
    ...(dice ? { prob: dice.prob, roll: dice.roll } : {}),
    ...(event ? { event } : {})
  });
  // 사건마다 자신감 · 흐름이 바뀐다 (v1.4)
  if (event) applyMentalEvent(match, rules, match.log[match.log.length - 1]);
}
