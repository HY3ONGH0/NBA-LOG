// =========================================
// skillPanel.js : 경기 화면의 스킬 표시 (v1.1)
// - 액티브 스킬 버튼 줄 (내 공격: 공격 스킬 / 상대 공격: 수비 스킬)
// - 공 가진 선수의 스킬 꼬리표 (패시브 · 액티브, 지금 켜져 있으면 강조)
// 계산은 js/engine/skills.js가 하고, 여기서는 보여 주기만 한다.
// =========================================
import { el } from './dom.js';
import { skillsOf, isSkillActive } from '../engine/skills.js';
import { activeSkillOptions, skillUsesLeft } from '../engine/activeSkills.js';
import { synergiesOf } from '../engine/synergy.js';
import { createSynergyTags } from './synergyPanel.js';

/**
 * 액티브 스킬 버튼 줄. 보여 줄 스킬이 없으면 null
 * @param {'offense'|'defense'} mode - 내 공격이면 공격 스킬, 상대 공격이면 수비 스킬
 * @param {(option: object) => void} onUse
 */
export function createSkillRow(match, rules, mode, onUse) {
  const options = activeSkillOptions(match, rules, 'home').filter((o) => o.skill.side === mode);
  if (!options.length) return null;
  const buttons = options.map((option) => {
    const name = option.member.player.nameKo;
    const sub = option.active ? '이번 공격에 사용 중' : option.usable ? `남은 횟수 ${option.left}/${option.skill.uses}` : option.reason;
    const legacy = option.skill.legacy; // Legacy (v1.5): 금색 버튼
    const button = el('button', {
      className: `action action--skill${legacy ? ' action--legacy' : ''}${option.active ? ' is-on' : ''}`,
      attrs: {
        type: 'button',
        disabled: !option.usable,
        'data-key': `skill:${option.slot}:${option.skill.skillId}`,
        title: option.skill.description,
        'aria-label': `스킬 ${option.skill.name} (${name}), ${sub}`
      }
    }, [
      el('span', { className: 'action__name', text: legacy ? `★ LEGACY ${option.skill.name}` : `✦ ${option.skill.name}` }),
      el('span', { className: 'action__pct num', text: `${option.left}/${option.skill.uses}` }),
      el('span', { className: 'action__sub', text: `${name} · ${sub}` })
    ]);
    button.addEventListener('click', () => onUse(option));
    return button;
  });
  return el('div', { className: 'actions__row actions__row--skill', attrs: { role: 'group', 'aria-label': '액티브 스킬' } }, [
    el('span', { className: 'actions__label', text: '스킬' }),
    ...buttons
  ]);
}

/** 선수 한 명의 스킬 · 시너지(v1.2) 꼬리표 (경기 화면 '공 가진 선수' 칸) */
export function createSkillTags(match, rules, side, slot) {
  const member = match.teams[side].roster[slot];
  const skills = skillsOf(member, rules);
  const synergyTags = createSynergyTags(synergiesOf(match, rules, side), slot);
  if (!skills.length && !synergyTags.length) return null;
  return el('ul', { className: 'skill-tags', attrs: { 'aria-label': '스킬 · 시너지' } }, [...skills.map((skill) => {
    const active = skill.type === 'active';
    const on = active && isSkillActive(match, side, slot, skill.skillId);
    const kind = active ? `액티브 ${skillUsesLeft(match, side, slot, skill)}/${skill.uses}` : '패시브';
    return el('li', { className: `skill-tag${active ? ' skill-tag--active' : ''}${skill.legacy ? ' skill-tag--legacy' : ''}${on ? ' is-on' : ''}`, attrs: { title: skill.description } }, [
      el('b', { text: skill.legacy ? `★ ${skill.name}` : `✦ ${skill.name}` }),
      el('span', { className: 'skill-tag__kind', text: on ? '사용 중' : kind })
    ]);
  }), ...synergyTags]);
}
