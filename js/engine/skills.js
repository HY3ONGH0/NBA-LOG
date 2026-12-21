// =========================================
// skills.js : 스킬 해석기 (v1.1, DOM 접근 없음, 순수 함수)
//
// 스킬은 data/skills.json에 "조건(when) + 효과(effects)"로 적혀 있고, 이 파일 하나가 모두 해석한다.
// (선수 · 스킬을 추가할 때 코드를 고치지 않아도 되게)
//
// 효과 종류 (effect.type)
//   prob        : 이 선수가 하는 행동 확률 +value              (예: Deep Range 3점 +4)
//   tightResist : 수비가 붙어(타이트) 깎이는 확률을 value 비율만큼 되돌림 (Fadeaway)
//   assist      : 이 선수에게 패스를 받은 동료의 슛 +value       (Joker Vision)
//   team        : 같은 팀 동료(자신 제외) 행동 +value            (The King)
//   defense     : 이 선수가 수비할 때 상대 행동 value (음수)     scope: team(상대 전원) · star(상대 에이스만)
//   block       : 이 선수의 블록 확률 +value                    (Chase-Down Block)
//   blockResist : 이 선수의 슛이 블록당할 확률 -value             (Quick Release)
//   rebound     : 팀 리바운드 확률 +value, 이 선수가 공을 잡을 가능성 x weight
//   andOne      : 골밑 득점 때 앤드원(파울) 확률 +value
//   freeThrow   : 자유투 확률 +value
//   stop        : 수비 성공(스틸 · 수비 리바운드) 뒤 다음 공격 슛 +value (Intensity)
// 조건 (effect.when)
//   afterPass · afterDrive · fastBreak · fastPass(속공 중 받은 패스) · zones(서 있는 자리) ·
//   clutch(클러치 타임) · finalPossessions(경기 마지막 n번의 공격)
// 값 조정: perAction(이번 공격에서 행동할수록 +), clutchScale(클러치면 x배)
// 카드 희귀도에 따라 같은 스킬도 세기가 다르다: data/match.json의 skillScale (예: Common x0.6 · Legendary x1)
//
// 액티브 스킬: type 'active', uses(경기당 횟수), side('offense' 공격 때 · 'defense' 상대 공격이 시작될 때),
//   withBall(공을 잡았을 때만), activate(쓰는 순간: open 자신 오픈 +n, starOpen 상대 에이스 오픈 +n)
//   쓴 공격 동안만 effects가 켜진다. 이름이 apply로 시작하는 함수는 match를 직접 바꾼다.
// v1.2: 시너지 · 팀 케미(synergy.js)의 효과도 같은 해석기로 처리한다. (칩 아이콘 ⚭, 희귀도 배율 없음)
// =========================================
import { isClutch } from './flow.js';
import { findStar } from './defense.js';
import { openOf, openInfo, setOpen } from './movement.js';
import { getPeriodLength } from './matchClock.js';
import { synergyEffectsFor, capSynergies } from './synergy.js';

const SHOTS = ['three', 'mid', 'layup', 'dunk'];

/** 선수 카드의 스킬 정의 목록 */
export function skillsOf(member, rules) {
  return (member?.card?.skills ?? []).map((id) => rules.skills?.[id]).filter(Boolean);
}

export function isSkillActive(match, side, slot, skillId) {
  return (match.activeSkills ?? []).some((a) => a.side === side && a.slot === slot && a.skillId === skillId);
}

/**
 * 지금 켜져 있는 효과 (패시브는 항상, 액티브는 쓴 공격 동안만, 시너지는 멤버에게)
 * @returns {{ skill:{name:string}, effect:object, member:object, slot:string, scale:number, kind:'skill'|'synergy', icon:string, slots?:string[] }[]}
 */
export function liveEffects(match, rules, side, slot, type) {
  const member = match.teams[side].roster[slot];
  const found = [];
  const scale = skillScaleOf(member, rules);
  for (const skill of skillsOf(member, rules)) {
    if (skill.type === 'active' && !isSkillActive(match, side, slot, skill.skillId)) continue;
    for (const effect of skill.effects ?? []) if (effect.type === type) found.push({ skill, effect, member, slot, scale, kind: 'skill', icon: '✦' });
  }
  if (rules.synergies) {
    for (const { syn, effect } of synergyEffectsFor(match, rules, side, slot, type)) {
      found.push({ skill: { name: syn.name, skillId: syn.id }, effect, member, slot, scale: 1, kind: 'synergy', icon: '⚭', slots: syn.slots });
    }
  }
  return found;
}

function matchesAction(effect, id, isPlay = false) {
  const list = effect.actions;
  if (!list) return true;
  if (isPlay) return list.includes('play') || list.includes(id);
  return list.includes(id) || (list.includes('shot') && SHOTS.includes(id));
}

/** 경기 마지막 n번의 공격 안인가 (4쿼터 · 연장) */
function inFinalPossessions(match, rules, count) {
  return match.period >= rules.periods && getPeriodLength(match, rules) - match.periodPossessions <= count;
}

function conditionMet(when, match, rules, slot) {
  if (!when) return true;
  if (when.afterPass && !match.lastPasser) return false;
  if (when.afterDrive && match.lastMove !== 'drive') return false;
  if (when.fastBreak && !match.fastBreak) return false;
  if (when.fastPass && !(match.lastPasser && match.lastPassFast)) return false;
  if (when.zones && !when.zones.includes(match.spots?.[slot])) return false;
  if (when.clutch && !isClutch(match, rules)) return false;
  if (when.finalPossessions && !inFinalPossessions(match, rules, when.finalPossessions)) return false;
  return true;
}

/** 카드 희귀도에 따른 스킬 세기 배수 */
export function skillScaleOf(member, rules) {
  return rules.skillScale?.[member?.card?.rarity] ?? 1;
}

function valueOf(effect, match, rules, scale = 1) {
  let value = effect.value + (effect.perAction ?? 0) * match.actionsUsed;
  if (effect.clutchScale && isClutch(match, rules)) value *= effect.clutchScale;
  return Math.round(value * scale * 10) / 10;
}

function noteOf(effect, match, rules) {
  const notes = [];
  if (effect.note) notes.push(effect.note);
  if (effect.clutchScale && isClutch(match, rules)) notes.push(`클러치 x${effect.clutchScale}`);
  return notes.length ? ` (${notes.join(' · ')})` : '';
}

function other(side) {
  return side === 'home' ? 'away' : 'home';
}

/**
 * 공격 팀 행동 하나에 붙는 스킬 보정 (probability.js가 부른다)
 * @param {string} id - 행동 id (three, pass, pickAndRoll ...)
 * @param {boolean} isPlay - 전술이면 true
 * @returns {{ kind:'skill', label:string, value:number, skill:string }[]}
 */
export function skillModifiers(match, rules, id, isPlay = false) {
  if (!rules.skills && !rules.synergies) return [];
  const side = match.offense;
  const team = match.teams[side];
  const modifiers = [];
  const add = (value, label, skill, kind = 'skill', icon = '✦') => {
    if (value) modifiers.push({ kind, label, value, skill: skill.name, icon });
  };

  // 1) 공 가진 선수의 스킬
  for (const { skill, effect, member, scale, kind, icon, slots } of liveEffects(match, rules, side, match.ball, 'prob')) {
    if (matchesAction(effect, id, isPlay) && conditionMet(effect.when, match, rules, match.ball)) {
      add(valueOf(effect, match, rules, scale), `${icon} ${skill.name}${noteOf(effect, match, rules)}`, skill, kind, icon);
    }
  }
  if (!isPlay && SHOTS.includes(id) && openOf(match, match.ball) < 0) {
    const tight = openInfo(match, rules, match.ball).shot ?? 0;
    for (const { skill, effect, member, scale, kind, icon, slots } of liveEffects(match, rules, side, match.ball, 'tightResist')) {
      const share = Math.min(1, effect.value * skillScaleOf(member, rules));
      if (matchesAction(effect, id)) add(Math.round(-tight * share * 10) / 10, `${icon} ${skill.name} (타이트 버팀)`, skill, kind, icon);
    }
  }

  // 2) 방금 패스해 준 선수의 스킬 (슛만)
  if (!isPlay && match.lastPasser && team.roster[match.lastPasser]) {
    for (const { skill, effect, member, scale, kind, icon, slots } of liveEffects(match, rules, side, match.lastPasser, 'assist')) {
      if (effect.membersOnly && !slots?.includes(match.ball)) continue; // 시너지 멤버끼리 주고받은 패스만
      if (matchesAction(effect, id) && conditionMet(effect.when, match, rules, match.lastPasser)) {
        add(valueOf(effect, match, rules, scale), kind === 'synergy' ? `⚭ ${skill.name} (${member.player.nameKo} 패스)` : `✦ ${member.player.nameKo}의 ${skill.name}${noteOf(effect, match, rules)}`, skill, kind, icon);
      }
    }
  }

  // 3) 동료가 켜 둔 팀 스킬 (자신 제외)
  for (const slot of Object.keys(team.roster)) {
    if (slot === match.ball) continue;
    for (const { skill, effect, member, scale, kind, icon, slots } of liveEffects(match, rules, side, slot, 'team')) {
      if (matchesAction(effect, id, isPlay) && conditionMet(effect.when, match, rules, slot)) {
        add(valueOf(effect, match, rules, scale), `${icon} ${member.player.nameKo}의 ${skill.name}${noteOf(effect, match, rules)}`, skill, kind, icon);
      }
    }
  }

  // 4) 수비 성공 뒤 기세 (Intensity)
  if (!isPlay && SHOTS.includes(id) && match.surge?.side === side) {
    modifiers.push({ kind: 'skill', label: `✦ ${match.surge.name}의 ${match.surge.skill} (수비 성공 뒤)`, value: match.surge.value, skill: match.surge.skill, icon: '✦' });
  }

  // 5) 상대 수비수의 스킬
  const defSide = other(side);
  const star = findStar(team);
  for (const slot of Object.keys(match.teams[defSide].roster)) {
    for (const { skill, effect, member, scale, kind, icon, slots } of liveEffects(match, rules, defSide, slot, 'defense')) {
      if (effect.scope === 'star' && match.ball !== star) continue;
      if (matchesAction(effect, id, isPlay) && conditionMet(effect.when, match, rules, slot)) {
        add(valueOf(effect, match, rules, scale), kind === 'synergy' ? `상대 ⚭ ${skill.name}` : `상대 ✦ ${member.player.nameKo}의 ${skill.name}${effect.scope === 'star' ? ' (에이스 전담)' : ''}`, skill, kind, icon);
      }
    }
  }
  return capSynergies(modifiers, rules.synergies?.cap);
}

/**
 * 블록 판정에 쓰는 스킬 (match.js → flow.rollBlock)
 * @returns {{ bonus: Object<string, {value:number, skill:string}>, resist: number }}
 *   bonus: 수비수별 블록 확률 보너스 / resist: 슈터가 블록을 덜 당하는 양
 */
export function blockSkills(match, rules, actionId) {
  const result = { bonus: {}, resist: 0 };
  if (!rules.skills && !rules.synergies) return result;
  const defSide = other(match.offense);
  for (const slot of Object.keys(match.teams[defSide].roster)) {
    for (const { skill, effect, member, scale, kind, icon, slots } of liveEffects(match, rules, defSide, slot, 'block')) {
      if (!matchesAction(effect, actionId) || !conditionMet(effect.when, match, rules, slot)) continue;
      const prev = result.bonus[slot];
      result.bonus[slot] = { value: (prev?.value ?? 0) + valueOf(effect, match, rules, scale), skill: `${icon} ${skill.name}` };
    }
  }
  for (const { effect, scale } of liveEffects(match, rules, match.offense, match.ball, 'blockResist')) {
    if (matchesAction(effect, actionId)) result.resist += valueOf(effect, match, rules, scale);
  }
  return result;
}

/**
 * 리바운드 스킬: 팀 확률 보너스와 선수별 가중치 배수
 * @returns {{ chance:number, weights:Object<string, number>, names:string[] }}
 */
export function reboundSkills(match, rules, side) {
  const result = { chance: 0, weights: {}, names: [] };
  if (!rules.skills && !rules.synergies) return result;
  for (const slot of Object.keys(match.teams[side].roster)) {
    for (const { skill, effect, member, scale, kind, icon, slots } of liveEffects(match, rules, side, slot, 'rebound')) {
      result.chance += valueOf(effect, match, rules, scale);
      result.weights[slot] = (result.weights[slot] ?? 1) * (effect.weight ?? 1);
      result.names.push(skill.name);
    }
  }
  return result;
}

/** 골밑 득점 선수의 앤드원 · 자유투 보너스 */
export function finishSkills(match, rules, slot) {
  const result = { andOne: 0, freeThrow: 0, names: [] };
  if (!rules.skills && !rules.synergies) return result;
  for (const type of ['andOne', 'freeThrow']) {
    for (const { skill, effect, member, scale, kind, icon, slots } of liveEffects(match, rules, match.offense, slot, type)) {
      result[type] += valueOf(effect, match, rules, scale);
      result.names.push(skill.name);
    }
  }
  return result;
}

/** 수비 성공 뒤 기세를 올리는 선수 (side 팀, 없으면 null) */
export function stopSurge(match, rules, side) {
  if (!rules.skills && !rules.synergies) return null;
  for (const slot of Object.keys(match.teams[side].roster)) {
    const [found] = liveEffects(match, rules, side, slot, 'stop');
    if (found) return { side, slot, name: found.member.player.nameKo, skill: found.skill.name, value: valueOf(found.effect, match, rules, found.scale) };
  }
  return null;
}

// ---------- 액티브 스킬 ----------
export function skillUsesLeft(match, side, slot, skill) {
  return skill.uses - (match.skillUses?.[side]?.[`${slot}:${skill.skillId}`] ?? 0);
}

/**
 * side 팀이 가진 액티브 스킬과 지금 쓸 수 있는지
 * @returns {{ slot:string, skill:object, member:object, left:number, usable:boolean, reason:string, active:boolean }[]}
 */
export function activeSkillOptions(match, rules, side) {
  const list = [];
  if (!rules.skills) return list;
  for (const [slot, member] of Object.entries(match.teams[side].roster)) {
    for (const skill of skillsOf(member, rules)) {
      if (skill.type !== 'active') continue;
      const left = skillUsesLeft(match, side, slot, skill);
      const active = isSkillActive(match, side, slot, skill.skillId);
      list.push({ slot, skill, member, left, active, ...usability(match, side, slot, skill, left, active) });
    }
  }
  return list;
}

function usability(match, side, slot, skill, left, active) {
  const no = (reason) => ({ usable: false, reason });
  if (match.finished) return no('경기 종료');
  if (active) return no('이번 공격에 사용 중');
  if (left <= 0) return no('이번 경기에서 다 썼어요');
  if (skill.side === 'offense') {
    if (match.offense !== side) return no('내 공격 때만');
    if (skill.withBall && match.ball !== slot) return no('공을 잡았을 때만');
  } else {
    if (match.offense === side) return no('상대 공격 때만');
    if (match.actionsUsed > 0 || match.scheme) return no('상대 공격이 시작될 때만 (수비 작전 전)');
  }
  return { usable: true, reason: '' };
}

/** 액티브 스킬 사용 (match를 직접 바꿈). 못 쓰면 오류 */
export function applySkillUse(match, rules, side, slot, skillId) {
  const option = activeSkillOptions(match, rules, side).find((o) => o.slot === slot && o.skill.skillId === skillId);
  if (!option || !option.usable) throw new Error(`스킬을 쓸 수 없습니다: ${skillId} (${option?.reason ?? '없는 스킬'})`);
  const key = `${slot}:${skillId}`;
  const sideUses = { ...(match.skillUses?.[side] ?? {}) };
  sideUses[key] = (sideUses[key] ?? 0) + 1;
  match.skillUses = { ...(match.skillUses ?? {}), [side]: sideUses };
  match.activeSkills = [...(match.activeSkills ?? []), { side, slot, skillId }];
  const activate = option.skill.activate ?? {};
  if (activate.open) setOpen(match, slot, openOf(match, slot) + activate.open);
  let star = null;
  if (activate.starOpen) {
    star = findStar(match.teams[match.offense]);
    setOpen(match, star, openOf(match, star) + activate.starOpen);
  }
  return { skill: option.skill, member: option.member, star };
}
