// =========================================
// lineupCandidates.js : 팀 편성 화면 오른쪽 후보 목록
// =========================================
import { el, withObjectParticle } from './dom.js';
import { getState, setLineupSlot, getOwnedCards } from '../core/state.js';
import { getPositionFit, previewPlacement, isBenchSlot } from '../engine/lineupRules.js';
import { getSlotOvr, getCardOvr } from '../engine/ovr.js';
import { openCardDetail } from './cardDetail.js';
import { synergyGain } from './synergyPanel.js';

export const FIT_TEXT = { main: '주 포지션', sub: '부 포지션', other: '그 외 포지션', bench: '벤치' };
const FIT_ORDER = { main: 0, sub: 1, other: 2, bench: 0 };

/** 칸 이름 (벤치 칸은 '벤치 1') */
export function slotName(config, slot) {
  return isBenchSlot(config, slot) ? `벤치 ${config.benchSlots.indexOf(slot) + 1}` : slot;
}

export function createCandidates(state, view, redraw) {
  const { data, lineup } = state;
  const position = view.selected;
  const bench = isBenchSlot(data.config, position); // 벤치 칸 (v1.3): 포지션 상관없이 카드 OVR로
  const name = slotName(data.config, position);

  // 가지고 있는 카드만 후보가 된다 (v0.5~)
  const rows = getOwnedCards().map((card) => {
    const player = data.playersById[card.playerId];
    const fit = bench ? 'bench' : getPositionFit(player, position);
    const preview = previewPlacement(lineup, position, card.cardId, data);
    const slotOvr = bench ? getCardOvr(card, player, data.config) : getSlotOvr(card, player, position, data.config).ovr;
    const isCurrent = lineup[position] === card.cardId;
    // 이 칸에 넣으면 새로 켜지는 시너지 (v1.2, 시너지는 주전 다섯 명만)
    const gain = bench || isCurrent || preview.blocked ? [] : synergyGain(lineup, position, card.cardId, data);
    return { card, player, fit, preview, slotOvr, isCurrent, gain };
  });
  // 주 포지션 → 부 포지션 → 그 외, 같은 그룹은 이 칸 OVR 높은 순
  rows.sort((a, b) => FIT_ORDER[a.fit] - FIT_ORDER[b.fit] || b.slotOvr - a.slotOvr || b.card.cost - a.card.cost);

  const list = el('ul', { className: 'candidate-list' });
  for (const row of rows) {
    const detail = el('button', {
      className: 'candidate__detail',
      text: '상세',
      attrs: { type: 'button', 'aria-label': `${row.player.nameKo} 카드 상세 보기` }
    });
    detail.addEventListener('click', () => openCardDetail(row.card.cardId, data, redraw));
    list.append(el('li', { className: 'candidate-row' }, [createCandidateButton(row, position, view, redraw), detail]));
  }

  const remaining = data.config.teamCostLimit - costWithout(lineup, position, data);
  return el('aside', { className: 'candidates', attrs: { 'aria-label': `${name} 후보 선수` } }, [
    el('div', { className: 'candidates__head' }, [
      el('h2', { className: 'candidates__title', text: `${name} 후보` }),
      el('span', { className: 'candidates__remain', text: `이 칸에 쓸 수 있는 코스트 ${remaining}` })
    ]),
    list,
    el('p', { className: 'candidates__foot', text: `보유 카드 ${rows.length}장 · 팩 상점에서 더 얻을 수 있어요` })
  ]);
}

function costWithout(lineup, position, data) {
  let total = 0;
  for (const [p, cardId] of Object.entries(lineup)) {
    if (p !== position && cardId) total += data.cardsById[cardId].cost; // 코스트는 성장해도 그대로
  }
  return total;
}

function createCandidateButton(row, position, view, redraw) {
  const { card, player, fit, preview, slotOvr, isCurrent, gain } = row;
  let noteClass = 'candidate__note';
  if (preview.blocked || preview.warning) noteClass += ' candidate__note--warn';

  const button = el('button', {
    className: `candidate candidate--${card.rarity.toLowerCase()}${isCurrent ? ' candidate--current' : ''}`,
    attrs: { type: 'button', disabled: preview.blocked || isCurrent }
  }, [
    el('span', { className: 'candidate__ovr', attrs: { title: fit === 'bench' ? '주 포지션 OVR' : '이 칸에 넣었을 때 OVR' } }, [
      el('span', { className: 'candidate__ovr-num num', text: String(slotOvr) }),
      el('span', { className: 'candidate__ovr-label num', text: 'OVR' })
    ]),
    el('span', { className: 'candidate__info' }, [
      el('span', { className: 'candidate__name', text: player.nameKo }),
      el('span', { className: 'candidate__meta', text: `${card.season} ${card.label} · ${player.positions.main}${player.positions.sub.length ? '/' + player.positions.sub.join('/') : ''}` }),
      el('span', { className: noteClass, text: isCurrent ? '지금 이 칸에 있어요' : preview.note }),
      gain.length ? el('span', { className: 'candidate__synergy', text: `⚭ ${gain.join(' · ')}` }) : null
    ].filter(Boolean)),
    el('span', { className: 'candidate__side' }, [
      el('span', { className: 'candidate__cost num', text: `C${card.cost}` }),
      el('span', { className: `fit-tag fit-tag--${fit}`, text: FIT_TEXT[fit] })
    ])
  ]);

  button.addEventListener('click', () => {
    setLineupSlot(position, card.cardId);
    view.message = `${slotName(getState().data.config, position)} 칸에 ${withObjectParticle(player.nameKo)} 넣었어요.`;
    // 다음 빈 칸으로 자동 이동
    const { data, lineup } = getState();
    const nextEmpty = data.config.positions.find((p) => !lineup[p]);
    if (nextEmpty) view.selected = nextEmpty;
    redraw();
  });
  return button;
}
