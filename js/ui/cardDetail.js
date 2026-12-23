// =========================================
// cardDetail.js : 카드 상세 창 (성장, 능력치 막대, 포지션별 OVR, 스킬)
// 닫기: 닫기 버튼, ESC 키, 바깥 어두운 곳 클릭
// =========================================
import { el } from './dom.js';
import { createCardView } from './cardView.js';
import { getCardOvr, getSlotOvr } from '../engine/ovr.js';
import { getState, getEffectiveCard } from '../core/state.js';
import { createGrowthPanel } from './growthPanel.js';
import { createCardSynergies } from './synergyPanel.js';
import { createCharacterInfo } from './clutchPanel.js';

const FIT_TEXT = { main: '주', sub: '부', other: '그 외' };

/**
 * 카드 상세 창을 연다.
 * @param {string} cardId
 * @param {object} data - 게임 데이터
 * @param {() => void} [onChange] - 카드를 성장시켰다면 창을 닫을 때 불러서 뒤 화면을 새로 그린다
 */
export function openCardDetail(cardId, data, onChange) {
  const opener = document.activeElement; // 닫으면 포커스를 돌려줄 곳
  const titleId = `card-detail-title-${cardId}`;
  const closeButton = el('button', { className: 'card-detail__close', text: '닫기 ✕', attrs: { type: 'button' } });
  const dialog = el('section', {
    className: 'card-detail',
    attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId }
  });
  let changed = false;
  let message = null;

  // 성장 버튼을 누르면 창 안쪽만 다시 그린다
  function draw(focusAction) {
    const card = getEffectiveCard(cardId);
    const player = data.playersById[card.playerId];
    const team = data.franchisesById[card.team];
    dialog.replaceChildren(
      closeButton,
      el('div', { className: 'card-detail__left' }, [createCardView(card, data, { size: 'lg' })]),
      el('div', { className: 'card-detail__right' }, [
        el('p', { className: 'card-detail__kicker', text: `${card.season} · ${card.label} · ${card.rarity.toUpperCase()}` }),
        el('h2', { className: 'card-detail__title', text: player.nameKo, attrs: { id: titleId } }),
        el('p', { className: 'card-detail__sub', text: `${player.name} · ${team.city}` }),
        createFacts(card, player, data),
        createGrowthPanel(card, data, message, (actionResult) => {
          changed = true;
          message = actionResult;
          draw(actionResult.action);
        }),
        el('h3', { className: 'card-detail__h', text: '포지션별 OVR (포지션 보정 포함)' }),
        createPositionOvr(card, player, data),
        el('h3', { className: 'card-detail__h', text: card.growth ? '능력치 (초록 숫자 = 성장으로 오른 양, ★ = 잠재력)' : '능력치' }),
        createStatGroups(card, data.config),
        el('h3', { className: 'card-detail__h', text: '스킬' }),
        createSkills(card, data),
        el('h3', { className: 'card-detail__h', text: '클러치 · 성격 · Legacy' }), // v1.5
        createCharacterInfo(card, player, data),
        el('h3', { className: 'card-detail__h', text: '시너지 · 팀 케미' }),
        createCardSynergies(card, data),
        createOtherSeasons(card, data, (otherId) => {
          close();
          openCardDetail(otherId, data, onChange);
        }),
        el('p', { className: 'card-detail__note', text: '패시브 스킬은 조건이 맞으면 저절로, 액티브 스킬은 경기 화면의 "스킬" 줄에서 직접 써요 (확률 근거의 ✦ 칩). 선수 사진은 나중에 직접 넣을 수 있게 할 예정이에요.' })
      ])
    );
    if (focusAction) dialog.querySelector(`[data-action="${focusAction}"]`)?.focus();
  }

  draw();

  const backdrop = el('div', { className: 'modal-backdrop' }, [dialog]);

  function close() {
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    if (changed && onChange) onChange();
    if (opener && document.body.contains(opener)) opener.focus();
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      close();
      return;
    }
    // Tab 키가 창 밖으로 나가지 않게 한다
    if (event.key === 'Tab') {
      const focusable = dialog.querySelectorAll('button:not(:disabled)');
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  closeButton.addEventListener('click', close);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) close();
  });
  document.addEventListener('keydown', onKeyDown);

  document.body.append(backdrop);
  closeButton.focus();
  return close;
}

function createFacts(card, player, data) {
  const positions = [player.positions.main, ...player.positions.sub].join(' / ');
  const facts = [
    ['OVR', String(getCardOvr(card, player, data.config))],
    ['코스트', String(card.cost)],
    ['포지션', positions],
    ['희귀도', card.rarity],
    ['보유', getOwnedText(card.cardId)]
  ];
  return el('div', { className: 'card-detail__facts' }, facts.map(([label, value]) =>
    el('div', { className: 'fact' }, [
      el('span', { className: 'fact__label', text: label }),
      el('span', { className: 'fact__value', text: value })
    ])
  ));
}

/** 보유 여부와 중복 수 */
function getOwnedText(cardId) {
  const entry = getState().save?.collection.cards[cardId];
  if (!entry) return '미보유';
  return entry.dupes ? `보유 · 중복 ${entry.dupes}` : '보유';
}

/**
 * 같은 선수의 다른 시즌 카드 목록 (v0.6). 누르면 그 카드 상세로 바뀐다.
 * 라인업에는 같은 선수의 카드를 한 장만 넣을 수 있다.
 */
function createOtherSeasons(card, data, onSelect) {
  const others = data.cards.filter((other) => other.playerId === card.playerId && other.cardId !== card.cardId);
  if (!others.length) return el('span', { attrs: { hidden: true } });
  const player = data.playersById[card.playerId];
  return el('section', { className: 'other-seasons' }, [
    el('h3', { className: 'card-detail__h', text: `${player.nameKo}의 다른 시즌 카드 (라인업에는 한 장만)` }),
    el('ul', { className: 'other-seasons__list' }, others.map((other) => {
      const button = el('button', {
        className: `other-season other-season--${other.rarity.toLowerCase()}`,
        attrs: { type: 'button' }
      }, [
        el('span', { className: 'other-season__ovr num', text: String(getCardOvr(getEffectiveCard(other.cardId), player, data.config)) }),
        el('span', { className: 'other-season__text' }, [
          el('b', { text: `${other.season} ${other.label}` }),
          el('span', { text: `${other.rarity} · 코스트 ${other.cost} · ${getOwnedText(other.cardId)}` })
        ])
      ]);
      button.addEventListener('click', () => onSelect(other.cardId));
      return el('li', {}, [button]);
    }))
  ]);
}

function createPositionOvr(card, player, data) {
  return el('div', { className: 'pos-ovr' }, data.config.positions.map((position) => {
    const { ovr, fit } = getSlotOvr(card, player, position, data.config);
    return el('div', { className: `pos-ovr__item pos-ovr__item--${fit}` }, [
      el('span', { className: 'num', text: position }),
      el('span', { className: 'pos-ovr__value', text: String(ovr) }),
      el('span', { text: FIT_TEXT[fit] })
    ]);
  }));
}

function createStatGroups(card, config) {
  return el('div', { className: 'stat-groups' }, Object.entries(config.statGroups).map(([groupName, keys]) =>
    el('div', { className: 'stat-group' }, [
      el('h4', { className: 'stat-group__title', text: groupName }),
      ...keys.map((key) => createStatRow(key, card.stats[key], config, card.growth))
    ])
  ));
}

function createStatRow(key, value, config, growth) {
  const isPotential = Boolean(growth?.potentialOpen && growth.potentialStats.includes(key));
  const name = (config.statLabels[key] || key) + (isPotential ? ' ★' : '');
  const bonus = growth?.bonus[key] ?? 0;
  let fillClass = 'stat-row__fill';
  if (value >= 90) fillClass += ' stat-row__fill--elite';
  else if (value >= 80) fillClass += ' stat-row__fill--high';
  return el('div', { className: 'stat-row' }, [
    el('span', { className: 'stat-row__name', text: name }),
    el('span', {
      className: 'stat-row__bar',
      attrs: { role: 'meter', 'aria-label': name, 'aria-valuemin': 0, 'aria-valuemax': 99, 'aria-valuenow': value }
    }, [el('span', { className: fillClass, attrs: { style: `width:${value}%` } })]),
    el('span', { className: 'stat-row__value', text: String(value) }),
    el('span', { className: 'stat-row__bonus num', text: bonus ? `+${bonus}` : '' })
  ]);
}

function createSkills(card, data) {
  return el('ul', { className: 'skill-list' }, card.skills.map((skillId) => {
    const skill = data.skillsById[skillId];
    // v1.1: 패시브 · 액티브(경기당 횟수) 표시, 아직 없는 시스템과 이어진 효과는 '준비 중'
    const active = skill.type === 'active';
    return el('li', { className: 'skill' }, [
      el('p', { className: 'skill__name' }, [
        skill.name,
        el('span', { className: `skill__type${active ? ' skill__type--active' : ''}`, text: active ? `액티브 · 경기당 ${skill.uses}번` : '패시브' }),
        el('span', { className: 'skill__type', text: `세기 x${data.match.skillScale?.[card.rarity] ?? 1} (${card.rarity})`, attrs: { title: '같은 스킬도 카드 희귀도가 높을수록 효과가 커요' } })
      ]),
      el('p', { className: 'skill__desc', text: skill.description }),
      skill.later ? el('p', { className: 'skill__later', text: skill.later }) : null
    ].filter(Boolean));
  }));
}
