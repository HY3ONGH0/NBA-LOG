// =========================================
// lineup.js : 팀 편성 화면
// =========================================
import { el } from './dom.js';
import { getState, setLineupSlot, confirmLineup } from '../core/state.js';
import { getPositionFit, validateLineup, previewPlacement } from '../engine/lineupRules.js';

const FIT_TEXT = { main: '주 포지션', sub: '부 포지션', other: '그 외 포지션' };
const FIT_ORDER = { main: 0, sub: 1, other: 2 };

/**
 * 팀 편성 화면을 만든다. 상태가 바뀌면 화면 안쪽만 다시 그린다.
 * @param {{ goTo: (screen: string) => void }} ctx
 */
export function renderLineup({ goTo }) {
  const root = el('main', { className: 'lineup' });
  const { data, lineup } = getState();

  // 처음 들어오면 첫 번째 빈 칸을 골라 둔다
  const firstEmpty = data.config.positions.find((p) => !lineup[p]);
  const view = { selected: firstEmpty || data.config.positions[0], message: '' };

  const header = el('header', { className: 'lineup__header' }, [
    createBackButton(goTo),
    el('h1', { className: 'lineup__title', text: '팀 편성' }),
    el('p', { className: 'lineup__hint', text: '칸을 고른 뒤 오른쪽 목록에서 선수를 누르면 배치됩니다.' })
  ]);
  const content = el('div', { className: 'lineup__content' });
  root.append(header, content);

  function redraw() {
    const state = getState();
    const result = validateLineup(state.lineup, state.data);
    content.replaceChildren(
      el('div', { className: 'lineup__main' }, [
        createSummary(result, state.data),
        createSlots(state, view, redraw),
        createRules(state.data.config)
      ]),
      createCandidates(state, view, redraw),
      createStatusBar(state, result, view, redraw)
    );
  }

  redraw();
  return root;
}

function createBackButton(goTo) {
  const button = el('button', { className: 'back-button', text: '◀ 메인', attrs: { type: 'button' } });
  button.addEventListener('click', () => goTo('mainMenu'));
  return button;
}

// ---------- 위쪽 요약: 총 코스트 ----------
function createSummary(result, data) {
  const percent = Math.min(100, (result.totalCost / result.costLimit) * 100);
  const meterClass = result.isOverCost ? 'meter__fill meter__fill--over' : 'meter__fill';
  return el('section', { className: 'lineup__summary', attrs: { 'aria-label': '라인업 요약' } }, [
    el('div', { className: 'stat-box stat-box--wide' }, [
      el('div', { className: 'stat-box__row' }, [
        el('span', { className: 'stat-box__label', text: '총 코스트' }),
        el('span', { className: `stat-box__value pixel${result.isOverCost ? ' is-danger' : ''}`, text: `${result.totalCost} / ${result.costLimit}` })
      ]),
      el('div', { className: 'meter', attrs: { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': result.costLimit, 'aria-valuenow': result.totalCost, 'aria-label': '총 코스트' } }, [
        el('div', { className: meterClass, attrs: { style: `width:${percent}%` } })
      ])
    ]),
    el('div', { className: 'stat-box' }, [
      el('span', { className: 'stat-box__label', text: '배치' }),
      el('span', { className: 'stat-box__value pixel', text: `${result.filled} / ${result.slots}` })
    ]),
    el('div', { className: 'stat-box' }, [
      el('span', { className: 'stat-box__label', text: '팀 평균 OVR' }),
      el('span', { className: 'stat-box__soon', text: '준비 중 · v0.3' })
    ]),
    el('div', { className: 'stat-box' }, [
      el('span', { className: 'stat-box__label', text: '감독' }),
      el('span', { className: 'stat-box__soon', text: '준비 중 · v1.7' })
    ])
  ]);
}

// ---------- 5개 칸 ----------
function createSlots(state, view, redraw) {
  const { data, lineup } = state;
  const list = el('section', { className: 'slots', attrs: { 'aria-label': '포지션 칸' } });

  for (const position of data.config.positions) {
    const cardId = lineup[position];
    const isSelected = view.selected === position;
    const slot = el('div', { className: `slot${isSelected ? ' slot--selected' : ''}${cardId ? '' : ' slot--empty'}` });

    const pick = el('button', {
      className: 'slot__pick',
      attrs: { type: 'button', 'aria-pressed': isSelected ? 'true' : 'false' }
    });
    pick.append(el('span', { className: 'slot__pos pixel', text: position }));

    if (cardId) {
      const card = data.cardsById[cardId];
      const player = data.playersById[card.playerId];
      const fit = getPositionFit(player, position);
      pick.append(
        el('span', { className: 'slot__name', text: player.nameKo }),
        el('span', { className: 'slot__meta', text: `${card.season} ${card.label}` }),
        el('span', { className: 'slot__cost pixel', text: `C${card.cost}` }),
        el('span', { className: `fit-tag fit-tag--${fit}`, text: fitLabel(fit, data.config) })
      );
      pick.setAttribute('aria-label', `${position} 칸: ${player.nameKo}. 눌러서 바꾸기`);
    } else {
      pick.append(
        el('span', { className: 'slot__plus pixel', text: '+', attrs: { 'aria-hidden': 'true' } }),
        el('span', { className: 'slot__empty-text', text: '선수 선택' })
      );
      pick.setAttribute('aria-label', `${position} 칸: 비어 있음. 눌러서 선수 고르기`);
    }

    pick.addEventListener('click', () => {
      view.selected = position;
      view.message = '';
      redraw();
    });
    slot.append(pick);

    if (cardId) {
      const remove = el('button', { className: 'slot__remove', text: '빼기', attrs: { type: 'button' } });
      remove.addEventListener('click', () => {
        setLineupSlot(position, null);
        view.selected = position;
        view.message = `${position} 칸을 비웠어요.`;
        redraw();
      });
      slot.append(remove);
    }
    list.append(slot);
  }
  return list;
}

// 받침이 있으면 '을', 없으면 '를'
function withObjectParticle(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}을(를)`;
  return word + (code % 28 ? '을' : '를');
}

function fitLabel(fit, config) {
  const penalty = config.positionPenalty[fit];
  return penalty ? `${FIT_TEXT[fit]} ${penalty}` : FIT_TEXT[fit];
}

function createRules(config) {
  const { sub, other } = config.positionPenalty;
  return el('p', { className: 'lineup__rules' }, [
    `코스트 한도 ${config.teamCostLimit} · 같은 선수의 다른 시즌 카드는 함께 넣을 수 없음 · 부 포지션 OVR ${sub} · 그 외 포지션 ${other}`
  ]);
}

// ---------- 오른쪽 후보 목록 ----------
function createCandidates(state, view, redraw) {
  const { data, lineup } = state;
  const position = view.selected;

  const rows = data.cards.map((card) => {
    const player = data.playersById[card.playerId];
    const fit = getPositionFit(player, position);
    const preview = previewPlacement(lineup, position, card.cardId, data);
    return { card, player, fit, preview, isCurrent: lineup[position] === card.cardId };
  });
  // 주 포지션 → 부 포지션 → 그 외, 같은 그룹은 코스트 높은 순
  rows.sort((a, b) => FIT_ORDER[a.fit] - FIT_ORDER[b.fit] || b.card.cost - a.card.cost);

  const list = el('ul', { className: 'candidate-list' });
  for (const row of rows) {
    list.append(el('li', {}, [createCandidateButton(row, position, view, redraw)]));
  }

  const remaining = data.config.teamCostLimit - costWithout(lineup, position, data);
  return el('aside', { className: 'candidates', attrs: { 'aria-label': `${position} 후보 선수` } }, [
    el('div', { className: 'candidates__head' }, [
      el('h2', { className: 'candidates__title', text: `${position} 후보` }),
      el('span', { className: 'candidates__remain', text: `이 칸에 쓸 수 있는 코스트 ${remaining}` })
    ]),
    list
  ]);
}

function costWithout(lineup, position, data) {
  let total = 0;
  for (const [p, cardId] of Object.entries(lineup)) {
    if (p !== position && cardId) total += data.cardsById[cardId].cost;
  }
  return total;
}

function createCandidateButton(row, position, view, redraw) {
  const { card, player, fit, preview, isCurrent } = row;
  let noteClass = 'candidate__note';
  if (preview.blocked || preview.warning) noteClass += ' candidate__note--warn';

  const button = el('button', {
    className: `candidate${isCurrent ? ' candidate--current' : ''}`,
    attrs: { type: 'button', disabled: preview.blocked || isCurrent }
  }, [
    el('span', { className: 'candidate__info' }, [
      el('span', { className: 'candidate__name', text: player.nameKo }),
      el('span', { className: 'candidate__meta', text: `${card.season} ${card.label} · ${player.positions.main}${player.positions.sub.length ? '/' + player.positions.sub.join('/') : ''}` }),
      el('span', { className: noteClass, text: isCurrent ? '지금 이 칸에 있어요' : preview.note })
    ]),
    el('span', { className: 'candidate__side' }, [
      el('span', { className: 'candidate__cost pixel', text: `C${card.cost}` }),
      el('span', { className: `fit-tag fit-tag--${fit}`, text: FIT_TEXT[fit] })
    ])
  ]);

  button.addEventListener('click', () => {
    setLineupSlot(position, card.cardId);
    view.message = `${position} 칸에 ${withObjectParticle(player.nameKo)} 넣었어요.`;
    // 다음 빈 칸으로 자동 이동
    const { data, lineup } = getState();
    const nextEmpty = data.config.positions.find((p) => !lineup[p]);
    if (nextEmpty) view.selected = nextEmpty;
    redraw();
  });
  return button;
}

// ---------- 아래 상태 줄 + 확정 버튼 ----------
function createStatusBar(state, result, view, redraw) {
  let text;
  let tone = 'info';
  if (state.confirmedLineup) {
    text = '라인업이 확정되었어요. 경기는 v0.7부터 할 수 있어요.';
    tone = 'ok';
  } else if (result.problems.length) {
    text = result.problems.join(' ');
    tone = result.isOverCost || result.duplicatePlayerIds.length ? 'danger' : 'info';
  } else {
    text = '모든 조건을 만족했어요. 라인업을 확정할 수 있어요.';
    tone = 'ok';
  }

  const confirm = el('button', {
    className: 'confirm-button',
    text: state.confirmedLineup ? '확정됨' : '라인업 확정',
    attrs: { type: 'button', disabled: !result.canConfirm || Boolean(state.confirmedLineup) }
  });
  confirm.addEventListener('click', () => {
    confirmLineup();
    redraw();
  });

  return el('footer', { className: 'lineup__status' }, [
    el('div', { className: 'status-text', attrs: { role: 'status', 'aria-live': 'polite' } }, [
      el('span', { className: `status-dot status-dot--${tone}`, attrs: { 'aria-hidden': 'true' } }),
      el('span', { text: view.message ? `${view.message} ${text}` : text })
    ]),
    confirm
  ]);
}
