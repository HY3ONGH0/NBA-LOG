// =========================================
// defense.js : 수비 작전 (v1.07, 순수 함수)
// 기본 수비 · 압박 수비 · 골밑 사수 · 에이스 더블팀 · 스위치 수비
// 공격이 시작될 때 수비 팀이 하나를 고르고, 그 공격 동안 상대 확률이 바뀐다.
// 숫자는 data/match.json의 defenseSchemes에 있다.
// =========================================
import { areaOf, openOf, setOpen } from './movement.js';

/** 고를 수 있는 수비 작전 id 목록 ('_설명' 같은 칸은 빼고) */
export function schemeIds(rules) {
  return Object.keys(rules.defenseSchemes).filter((id) => !id.startsWith('_'));
}

/** 지금 공격에 쓰이는 수비 작전 (안 골랐으면 기본 수비) */
export function schemeOf(match, rules) {
  return rules.defenseSchemes[match.scheme ?? 'basic'] ?? rules.defenseSchemes.basic;
}

/** 팀에서 능력치 합이 가장 높은 선수의 포지션 (에이스) */
export function findStar(team) {
  let best = null;
  for (const [slot, member] of Object.entries(team.roster)) {
    const total = Object.values(member.stats).reduce((a, b) => a + b, 0);
    if (!best || total > best.total) best = { slot, total };
  }
  return best.slot;
}

/** 더블팀을 갈 때 비워 두는 선수: 에이스를 빼고 슛(3점 + 미드)이 가장 약한 선수 */
export function leftOpenSlot(team, star) {
  let worst = null;
  for (const [slot, member] of Object.entries(team.roster)) {
    if (slot === star) continue;
    const shooting = member.stats.THREE + member.stats.MID;
    if (!worst || shooting < worst.shooting) worst = { slot, shooting };
  }
  return worst.slot;
}

/**
 * 수비 작전 때문에 생기는 확률 보정 (probability.js가 부른다)
 * @param {string} id - 행동 id (three, pass, pickAndRoll ...)
 * @param {boolean} isPlay - 전술이면 true
 */
export function schemeModifiers(match, rules, id, isPlay) {
  if (!match.scheme || match.scheme === 'basic') return [];
  const scheme = schemeOf(match, rules);
  if (scheme.starOnly && match.ball !== findStar(match.teams[match.offense])) return [];
  const value = isPlay ? scheme.plays?.[id] : scheme.mods?.[id];
  if (!value) return [];
  return [{ kind: 'scheme', label: `상대 수비: ${scheme.label}`, value }];
}

/**
 * 수비 작전을 고른 순간 코트가 바뀐다 (match를 직접 바꿈)
 * 압박: 공 가진 선수가 타이트 / 골밑 사수: 밖에 있는 선수가 비기 쉬움 / 더블팀: 에이스 타이트, 한 명이 와이드 오픈
 */
export function applySchemeShift(match, rules, rng) {
  const scheme = schemeOf(match, rules);
  const open = scheme.open ?? {};
  if (open.handler) setOpen(match, match.ball, openOf(match, match.ball) + open.handler);
  if (open.perimeterChance) {
    for (const slot of Object.keys(match.spots)) {
      if (slot === match.ball || areaOf(match, rules, slot) !== 'three') continue;
      if (rng.next() * 100 < open.perimeterChance) setOpen(match, slot, openOf(match, slot) + 1);
    }
  }
  if (open.star) {
    const team = match.teams[match.offense];
    const star = findStar(team);
    setOpen(match, star, openOf(match, star) + open.star);
    setOpen(match, leftOpenSlot(team, star), open.leftOpen);
  }
}
