// =========================================
// defensePanel.js : 수비 턴 - 수비 작전 고르기 (v1.07)
// 상대 공격이 시작되기 전에 작전 하나를 고른다. 버튼마다 '예상 실점'(상대가 가장 잘했을 때 기대 득점)을 보여 준다.
// =========================================
import { el, withSubjectParticle } from './dom.js';
import { evaluateDefenses } from '../engine/ai.js';
import { findStar, leftOpenSlot } from '../engine/defense.js';
import { createSkillRow } from './skillPanel.js';

const ACTION_NAMES = { three: '3점', mid: '미드', layup: '레이업', dunk: '덩크', drive: '돌파', pass: '패스' };

/**
 * @param {object} match - 상대가 공격할 차례인 경기
 * @param {(schemeId: string) => void} defend
 */
export function createDefensePanel(match, rules, defend, view) {
  const busy = view.playing;
  const opponent = match.teams.away;
  const star = findStar(opponent);
  const values = busy ? [] : evaluateDefenses(match, rules);
  const bestValue = Math.min(...values.map((item) => item.value));
  const info = el('p', { className: 'defense__info', attrs: { 'aria-live': 'polite' } });
  const describe = (id) => {
    const scheme = rules.defenseSchemes[id];
    let text = `${scheme.label}: ${scheme.desc}`;
    if (id === 'double') text += ` · 에이스 ${opponent.roster[star].player.nameKo}, 비워 두는 선수 ${opponent.roster[leftOpenSlot(opponent, star)].player.nameKo}`;
    info.textContent = text;
  };

  const buttons = values.map(({ id, value }) => {
    const scheme = rules.defenseSchemes[id];
    const button = el('button', {
      className: `action action--defense${value === bestValue ? ' action--best' : ''}`,
      attrs: { type: 'button', 'data-key': `defense:${id}`, 'aria-label': `${scheme.label}, 예상 실점 ${value.toFixed(2)}` }
    }, [
      el('span', { className: 'action__name', text: scheme.label }),
      el('span', { className: 'action__pct num', text: value.toFixed(2) }),
      el('span', { className: 'action__sub', text: effectText(scheme, rules) })
    ]);
    button.addEventListener('click', () => defend(id));
    button.addEventListener('mouseenter', () => describe(id));
    button.addEventListener('focus', () => describe(id));
    return button;
  });
  describe('basic');

  const holder = opponent.roster[match.ball].player.nameKo;
  return el('section', { className: `actions defense${busy ? ' actions--busy' : ''}`, attrs: { 'aria-label': '수비 작전', ...(busy ? { inert: '' } : {}) } }, [
    el('p', { className: 'defense__title' }, [
      el('b', { text: '수비 차례! ' }),
      `${withSubjectParticle(holder)} 공을 잡았어요. 수비 작전을 고르세요. 숫자는 상대의 예상 득점(낮을수록 좋은 수비)이에요.`
    ]),
    el('div', { className: 'actions__row actions__row--defense' }, buttons),
    createSkillRow(match, rules, 'defense', view.onSkill), // 수비 스킬 (v1.1): 수비 작전보다 먼저
    info
  ].filter(Boolean));
}

/** 작전 효과를 짧게: '돌파 -8 · 레이업 -7 · 밖 오픈↑' (행동 보정이 없으면 전술 보정을 같은 숫자끼리 묶어서) */
function effectText(scheme, rules) {
  const parts = Object.entries(scheme.mods ?? {}).map(([id, value]) => `${ACTION_NAMES[id] ?? id} ${signed(value)}`);
  if (!parts.length) {
    const groups = {};
    for (const [id, value] of Object.entries(scheme.plays ?? {})) (groups[value] ??= []).push(rules.tactics[id].label);
    for (const [value, labels] of Object.entries(groups).sort((a, b) => a[0] - b[0])) parts.push(`${labels.join('·')} ${signed(Number(value))}`);
  }
  if (scheme.open?.perimeterChance) parts.push('밖 오픈↑');
  if (scheme.open?.leftOpen) parts.push('한 명 와이드 오픈');
  if (scheme.starOnly) parts.unshift('에이스만');
  return parts.join(' · ') || '보정 없음';
}

function signed(value) {
  return `${value > 0 ? '+' : ''}${value}`;
}
