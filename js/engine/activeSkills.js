// =========================================
// activeSkills.js : 액티브 스킬 사용 (v1.5에 skills.js에서 나눠 왔다, 순수 함수)
// - 경기당 횟수(uses), 공격 · 수비 때(side), 공을 잡았을 때(withBall)
// - requires: 쓸 수 있는 조건 (v1.5 Legacy: 클러치 타임 등). skills.js의 조건(when)과 같은 모양
// - 쓰는 순간 효과(activate): open 자신 오픈 +n, starOpen 상대 에이스 오픈 +n
// =========================================
import { findStar } from './defense.js';
import { openOf, setOpen } from './movement.js';
import { skillsOf, isSkillActive, conditionMet } from './skills.js';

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
      list.push({ slot, skill, member, left, active, ...usability(match, rules, side, slot, skill, left, active) });
    }
  }
  return list;
}

function usability(match, rules, side, slot, skill, left, active) {
  const no = (reason) => ({ usable: false, reason });
  if (match.finished) return no('경기 종료');
  if (active) return no('이번 공격에 사용 중');
  if (left <= 0) return no('이번 경기에서 다 썼어요');
  if (skill.requires && !conditionMet(skill.requires, match, rules, slot)) return no(skill.requiresText ?? '조건이 맞을 때만');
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
