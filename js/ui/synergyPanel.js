// =========================================
// synergyPanel.js : 시너지 · 팀 케미 표시 (v1.2)
// - 라인업 화면: 켜진 시너지 · 한 명만 더 있으면 켜지는 조합
// - 후보 목록: 이 카드를 넣으면 새로 켜지는 시너지
// - 카드 상세: 이 선수가 낄 수 있는 시너지
// - 경기 화면: 팀 시너지 꼬리표
// 계산은 js/engine/synergy.js가 하고, 여기서는 보여 주기만 한다.
// =========================================
import { el } from './dom.js';
import { getEffectiveCard } from '../core/state.js';
import { findSynergies, nearSynergies } from '../engine/synergy.js';

const ACTION_NAMES = { three: '3점', mid: '미드', layup: '레이업', dunk: '덩크', drive: '돌파', pass: '패스', play: '전술', shot: '슛' };

/** 라인업(칸 → cardId)을 경기 팀과 같은 모양으로 (성장이 반영된 카드) */
export function rosterFromLineup(lineup, data) {
  const roster = {};
  // 시너지는 주전 다섯 명만 (벤치 칸 B1~B3은 빼고, v1.3)
  for (const slot of data.config.positions) {
    const cardId = lineup[slot];
    if (!cardId) continue;
    const card = getEffectiveCard(cardId);
    roster[slot] = { card, player: data.playersById[card.playerId], stats: card.stats };
  }
  return roster;
}

export function lineupSynergies(lineup, data) {
  return findSynergies(rosterFromLineup(lineup, data), data.synergies, data.franchisesById);
}

/** 이 카드를 position 칸에 넣으면 새로 켜지거나 단계가 오르는 시너지 이름 */
export function synergyGain(lineup, position, cardId, data) {
  const before = new Set(lineupSynergies(lineup, data).map((syn) => syn.name));
  return lineupSynergies({ ...lineup, [position]: cardId }, data).filter((syn) => !before.has(syn.name)).map((syn) => syn.name);
}

/** 효과를 짧게: '3점 +3 · 패스 받은 슛 +3' */
export function effectText(effects) {
  const names = (actions) => (actions ?? ['shot']).map((id) => ACTION_NAMES[id] ?? id).join('·');
  const signed = (value) => `${value > 0 ? '+' : ''}${value}`;
  return effects.map((effect) => {
    if (effect.type === 'prob') return `${names(effect.actions)} ${signed(effect.value)}`;
    if (effect.type === 'assist') return `${effect.membersOnly ? '멤버끼리 ' : ''}패스 받은 슛 ${signed(effect.value)}`;
    if (effect.type === 'defense') return `상대 ${names(effect.actions)} ${signed(effect.value)}`;
    if (effect.type === 'rebound') return `리바운드 ${signed(effect.value)}`;
    return `${effect.type} ${signed(effect.value)}`;
  }).join(' · ');
}

/** 라인업 화면의 시너지 칸 (한 화면에 맞게 한두 줄로) */
export function createSynergyPanel(lineup, data) {
  const roster = rosterFromLineup(lineup, data);
  const active = findSynergies(roster, data.synergies, data.franchisesById);
  const near = nearSynergies(roster, data.synergies);
  const nameOf = (slot) => roster[slot].player.nameKo;

  const chips = active.map((syn) => el('li', {
    className: `synergy-chip synergy-chip--${syn.kind}`,
    attrs: { title: `${syn.description}\n멤버: ${syn.slots.map(nameOf).join(' · ')}\n효과: ${effectText(syn.effects)}` }
  }, [
    el('b', { text: `⚭ ${syn.name}` }),
    el('span', { className: 'synergy-chip__effect', text: effectText(syn.effects) })
  ]));
  const hint = near.length
    ? `한 명만 더: ${near.map(({ def, missing }) => `${def.name}(${missing.map((id) => data.playersById[id].nameKo).join(' · ')})`).join(' · ')}`
    : '';
  return el('section', { className: 'synergy-panel', attrs: { 'aria-label': '시너지 · 팀 케미' } }, [
    el('span', { className: 'synergy-panel__title', text: `시너지 ${active.length}` }),
    chips.length
      ? el('ul', { className: 'synergy-chips' }, chips)
      : el('span', { className: 'synergy-panel__empty', text: '없음 · 같은 프랜차이즈 2명 이상이면 팀 케미, 정해진 조합 · 조건이면 시너지' }),
    hint ? el('p', { className: 'synergy-panel__hint', text: hint, attrs: { title: hint } }) : null
  ].filter(Boolean));
}

/** 카드 상세: 이 선수가 낄 수 있는 시너지 */
export function createCardSynergies(card, data) {
  const city = data.franchisesById[card.team]?.city ?? card.team;
  const rows = [el('li', { className: 'synergy-item synergy-item--chemistry' }, [
    el('b', { className: 'synergy-item__name', text: `⚭ 팀 케미 · ${city}` }),
    el('span', { className: 'synergy-item__effect', text: `${city} 카드와 2명 이상 함께 뛰면 Lv1~4` })
  ])];
  for (const def of data.synergies.synergies) {
    if (!def.players?.includes(card.playerId)) continue;
    const partners = def.players.filter((id) => id !== card.playerId).map((id) => data.playersById[id].nameKo).join(' · ');
    rows.push(el('li', { className: 'synergy-item synergy-item--synergy', attrs: { title: def.description } }, [
      el('b', { className: 'synergy-item__name', text: `⚭ ${def.name}` }),
      el('span', { className: 'synergy-item__members', text: `함께: ${partners}` }),
      el('span', { className: 'synergy-item__effect', text: effectText(def.effects) })
    ]));
  }
  // 조건 시너지: 이 카드 능력치가 조건을 넘으면 (칸 조건은 라인업에서)
  for (const def of data.synergies.synergies) {
    const c = def.condition;
    if (!c || !Object.entries(c.minStat ?? {}).every(([key, min]) => card.stats[key] >= min)) continue;
    rows.push(el('li', { className: 'synergy-item synergy-item--synergy', attrs: { title: def.description } }, [
      el('b', { className: 'synergy-item__name', text: `⚭ ${def.name}` }),
      el('span', { className: 'synergy-item__members', text: `조건 충족 선수 ${c.count}명 필요${c.slots ? ` (${c.slots.join(' · ')} 칸)` : ''}` }),
      el('span', { className: 'synergy-item__effect', text: effectText(def.effects) })
    ]));
  }
  return el('ul', { className: 'synergy-list synergy-list--card' }, rows);
}

/** 경기 화면: 공 가진 선수가 속한 시너지 꼬리표 */
export function createSynergyTags(synergies, slot) {
  const mine = synergies.filter((syn) => syn.slots.includes(slot));
  return mine.map((syn) => el('li', { className: 'skill-tag skill-tag--synergy', attrs: { title: `${syn.description} (${effectText(syn.effects)})` } }, [
    el('b', { text: `⚭ ${syn.name}` })
  ]));
}
