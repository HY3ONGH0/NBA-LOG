// =========================================
// lineup.js : 팀 편성 화면
// =========================================
import { el } from './dom.js';
import { getState, setLineupSlot, confirmLineup, getEffectiveCard } from '../core/state.js';
import { validateLineup } from '../engine/lineupRules.js';
import { getTeamOvr, getSlotOvr, getCardOvr } from '../engine/ovr.js';
import { createCardView, describeCard } from './cardView.js';
import { openCardDetail } from './cardDetail.js';
import { createCandidates, FIT_TEXT, slotName } from './lineupCandidates.js';
import { createSynergyPanel } from './synergyPanel.js';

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
        createBench(state, view, redraw), // 벤치 3칸 (v1.3)
        createSynergyPanel(state.lineup, state.data), // 시너지 · 팀 케미 (v1.2)
        createRules(state.data.config)
      ].filter(Boolean)),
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
  const teamOvr = getTeamOvr(getState().lineup, data, getEffectiveCard);
  return el('section', { className: 'lineup__summary', attrs: { 'aria-label': '라인업 요약' } }, [
    el('div', { className: 'stat-box stat-box--wide' }, [
      el('div', { className: 'stat-box__row' }, [
        el('span', { className: 'stat-box__label', text: '총 코스트' }),
        el('span', { className: `stat-box__value num${result.isOverCost ? ' is-danger' : ''}`, text: `${result.totalCost} / ${result.costLimit}` })
      ]),
      el('div', { className: 'meter', attrs: { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': result.costLimit, 'aria-valuenow': result.totalCost, 'aria-label': '총 코스트' } }, [
        el('div', { className: meterClass, attrs: { style: `width:${percent}%` } })
      ])
    ]),
    el('div', { className: 'stat-box', attrs: { title: '주전 · 벤치 (벤치는 비워 둬도 돼요)' } }, [
      el('span', { className: 'stat-box__label', text: '배치 · 벤치' }),
      el('span', { className: 'stat-box__value num', text: `${result.filled}/${result.slots} · ${result.benchFilled}/${result.benchSlots}` })
    ]),
    el('div', { className: 'stat-box', attrs: { title: '포지션 보정이 들어간 평균' } }, [
      el('span', { className: 'stat-box__label', text: '팀 평균 OVR' }),
      el('span', { className: 'stat-box__value num', text: teamOvr === null ? '-' : String(teamOvr) })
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
    const slot = el('div', { className: `slot${isSelected ? ' slot--selected' : ''}${cardId ? ' slot--filled' : ' slot--empty'}` });

    const pick = el('button', {
      className: 'slot__pick',
      attrs: { type: 'button', 'aria-pressed': isSelected ? 'true' : 'false' }
    });
    pick.append(el('span', { className: 'slot__pos num', text: position }));

    let card = null;
    let slotOvr = null;
    if (cardId) {
      card = getEffectiveCard(cardId);
      const player = data.playersById[card.playerId];
      slotOvr = getSlotOvr(card, player, position, data.config);
      pick.append(createCardView(card, data, { size: 'sm', tag: 'span' }));
      pick.setAttribute('aria-label', `${position} 칸: ${describeCard(card, data)}. 눌러서 바꾸기`);
    } else {
      pick.append(
        el('span', { className: 'slot__plus num', text: '+', attrs: { 'aria-hidden': 'true' } }),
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

    if (card) {
      slot.append(el('span', { className: `fit-tag fit-tag--${slotOvr.fit}` }, [
        `${fitLabel(slotOvr.fit, data.config)} · 이 칸 OVR `,
        el('b', { className: 'num', text: String(slotOvr.ovr) })
      ]));
      const detail = el('button', { className: 'slot__action', text: '상세', attrs: { type: 'button', 'aria-label': `${position} 칸 카드 상세 보기` } });
      detail.addEventListener('click', () => openCardDetail(card.cardId, data, redraw));
      const remove = el('button', { className: 'slot__action slot__action--remove', text: '빼기', attrs: { type: 'button' } });
      remove.addEventListener('click', () => {
        setLineupSlot(position, null);
        view.selected = position;
        view.message = `${position} 칸을 비웠어요.`;
        redraw();
      });
      slot.append(el('span', { className: 'slot__actions' }, [detail, remove]));
    }
    list.append(slot);
  }
  return list;
}

// ---------- 벤치 3칸 (v1.3) ----------
function createBench(state, view, redraw) {
  const { data, lineup } = state;
  const keys = data.config.benchSlots ?? [];
  if (!keys.length) return null;
  const items = keys.map((key) => {
    const cardId = lineup[key];
    const selected = view.selected === key;
    const card = cardId ? getEffectiveCard(cardId) : null;
    const player = card ? data.playersById[card.playerId] : null;
    const pick = el('button', {
      className: `bench-slot${selected ? ' bench-slot--selected' : ''}${card ? '' : ' bench-slot--empty'}`,
      attrs: { type: 'button', 'aria-pressed': String(selected), 'aria-label': `${slotName(data.config, key)}: ${card ? describeCard(card, data) : '비어 있음'}` }
    }, card
      ? [
          el('span', { className: 'bench-slot__ovr num', text: String(getCardOvr(card, player, data.config)) }),
          el('span', { className: 'bench-slot__name', text: player.nameKo }),
          el('span', { className: 'bench-slot__meta num', text: `${player.positions.main} · C${card.cost}` })
        ]
      : [el('span', { className: 'bench-slot__name', text: `+ ${slotName(data.config, key)}` })]);
    pick.addEventListener('click', () => {
      view.selected = key;
      view.message = '';
      redraw();
    });
    if (!card) return el('li', {}, [pick]);
    const remove = el('button', { className: 'bench-slot__remove', text: '×', attrs: { type: 'button', 'aria-label': `${slotName(data.config, key)} 비우기` } });
    remove.addEventListener('click', () => {
      setLineupSlot(key, null);
      view.selected = key;
      view.message = `${slotName(data.config, key)} 칸을 비웠어요.`;
      redraw();
    });
    return el('li', { className: 'bench-slot__item' }, [pick, remove]);
  });
  return el('section', { className: 'bench', attrs: { 'aria-label': '벤치' } }, [
    el('span', { className: 'bench__title', text: '벤치', attrs: { title: '경기 중 지친 주전과 교체해요. 코스트는 함께 계산돼요.' } }),
    el('ul', { className: 'bench__list' }, items)
  ]);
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

// ---------- 아래 상태 줄 + 확정 버튼 ----------
function createStatusBar(state, result, view, redraw) {
  let text;
  let tone = 'info';
  if (state.confirmedLineup) {
    text = "라인업이 확정되었어요. 메인 메뉴의 '빠른 경기'에서 경기할 수 있어요.";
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
