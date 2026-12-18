// =========================================
// synergy.js : 시너지 · 팀 케미 찾기 (v1.2, DOM 접근 없음, 순수 함수)
//
// - 팀 케미: 같은 프랜차이즈(카드의 team) 카드가 2~5명이면 Lv1~4
// - 시너지: 선수 조합(players) 또는 조건(condition: 칸 · 최소 능력치 · 인원)으로 켜진다
// 정의는 data/synergies.json, 효과(effects)는 스킬과 같은 모양이라 skills.js 해석기가 함께 처리한다.
// roster 모양: { PG: { card, player, stats }, ... } (경기 팀 · 라인업 화면 모두 같은 모양)
// =========================================

// 팀 전체에 한 번만 걸리는 효과 (멤버마다 겹치지 않게 첫 멤버에게만 붙인다)
const TEAM_TYPES = ['defense', 'rebound', 'stop', 'team'];

/**
 * 다섯 명에서 켜지는 시너지 · 팀 케미 목록
 * @param {object} roster
 * @param {object} defs - data/synergies.json
 * @param {object} [franchises] - teamId로 찾는 프랜차이즈 (이름 표시용)
 * @returns {{ id:string, kind:'chemistry'|'synergy', name:string, level?:number, franchise?:string,
 *            slots:string[], effects:object[], description:string }[]}
 */
export function findSynergies(roster, defs, franchises = {}) {
  if (!defs) return [];
  const entries = Object.entries(roster).filter(([, member]) => member?.card);
  const list = [];

  // 팀 케미
  const byTeam = {};
  for (const [slot, member] of entries) (byTeam[member.card.team] ??= []).push(slot);
  for (const [team, slots] of Object.entries(byTeam)) {
    const level = [...defs.chemistry.levels].reverse().find((l) => slots.length >= l.count);
    if (!level) continue;
    const city = franchises[team]?.city ?? team;
    list.push({ id: `chem_${team}`, kind: 'chemistry', name: `${city} 케미 Lv${level.level}`, level: level.level, franchise: team, slots, effects: level.effects, description: defs.chemistry.description });
  }

  // 시너지
  for (const def of defs.synergies) {
    const slots = membersOf(def, entries);
    if (slots) list.push({ id: def.synergyId, kind: 'synergy', name: def.name, slots, effects: def.effects, description: def.description });
  }
  return list;
}

/** 시너지 멤버 칸 목록 (켜지지 않으면 null) */
function membersOf(def, entries) {
  if (def.players) {
    const slots = def.players.map((playerId) => entries.find(([, member]) => member.player?.playerId === playerId)?.[0]);
    return slots.every(Boolean) ? slots : null;
  }
  const c = def.condition;
  const slots = entries
    .filter(([slot, member]) => (!c.slots || c.slots.includes(slot))
      && Object.entries(c.minStat ?? {}).every(([key, min]) => (member.stats ?? member.card.stats)[key] >= min))
    .map(([slot]) => slot);
  return slots.length >= c.count ? slots : null;
}

/**
 * 선수 조합 시너지 중 아직 한 명 이상 모자란 것 (라인업 화면 힌트)
 * @returns {{ def:object, have:string[], missing:string[] }[]} have · missing: playerId
 */
export function nearSynergies(roster, defs) {
  if (!defs) return [];
  const ids = new Set(Object.values(roster).filter(Boolean).map((member) => member.player?.playerId));
  const near = [];
  for (const def of defs.synergies) {
    if (!def.players) continue;
    const have = def.players.filter((id) => ids.has(id));
    if (have.length && have.length < def.players.length) near.push({ def, have, missing: def.players.filter((id) => !ids.has(id)) });
  }
  return near;
}

/** 경기 중 side 팀의 시너지 (createMatch가 만들어 둔 것, 예전 경기 상태면 새로 계산) */
export function synergiesOf(match, rules, side) {
  return match.synergies?.[side] ?? findSynergies(match.teams[side].roster, rules.synergies, rules.franchises);
}

/** slot 선수에게 걸리는 type 효과들 (팀 전체 효과는 첫 멤버에게만) */
export function synergyEffectsFor(match, rules, side, slot, type) {
  const found = [];
  for (const syn of synergiesOf(match, rules, side)) {
    if (!syn.slots.includes(slot)) continue;
    for (const effect of syn.effects) {
      if (effect.type !== type) continue;
      if (TEAM_TYPES.includes(type) && slot !== syn.slots[0]) continue;
      found.push({ syn, effect });
    }
  }
  return found;
}

/**
 * 한 행동에 붙는 시너지 보정 합계를 상한(synergies.json cap) 안으로 줄인다.
 * 시너지가 여러 개 겹친 팀이 너무 세지지 않게 (내 팀 · 상대 팀 모두 같은 규칙)
 * 넘으면 각 시너지 값을 같은 비율로 줄이고 이름 뒤에 '상한'을 붙인다.
 * @param {{kind:string, label:string, value:number}[]} modifiers - skillModifiers 결과
 * @param {{offense?:number, defense?:number}} [cap]
 */
export function capSynergies(modifiers, cap) {
  if (!cap) return modifiers;
  const groups = [
    { list: modifiers.filter((m) => m.kind === 'synergy' && !m.label.startsWith('상대')), limit: cap.offense },
    { list: modifiers.filter((m) => m.kind === 'synergy' && m.label.startsWith('상대')), limit: cap.defense }
  ];
  for (const { list, limit } of groups) {
    const total = list.reduce((sum, m) => sum + m.value, 0);
    if (limit == null || Math.abs(total) <= limit) continue;
    const ratio = limit / Math.abs(total);
    for (const m of list) {
      m.value = Math.round(m.value * ratio * 10) / 10;
      m.label += ' · 상한';
    }
  }
  return modifiers;
}
