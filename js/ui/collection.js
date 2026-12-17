// =========================================
// collection.js : 컬렉션 화면 (카드 목록, 검색, 필터, 정렬)
// =========================================
import { el } from './dom.js';
import { getState, getOwnedCards, getEffectiveCard } from '../core/state.js';
import { filterCards, createDefaultFilter, SORT_OPTIONS } from '../engine/collectionFilter.js';
import { createCardView, describeCard } from './cardView.js';
import { openCardDetail } from './cardDetail.js';

// 다른 화면에 갔다 와도 검색 조건이 남아 있도록 화면 밖에 보관
let savedFilter = createDefaultFilter();

/**
 * 컬렉션 화면을 만든다.
 * 검색창에 글자를 칠 때 포커스가 사라지지 않게, 카드 목록 부분만 다시 그린다.
 * @param {{ goTo: (screen: string) => void }} ctx
 */
export function renderCollection({ goTo }) {
  const { data } = getState();
  const filter = savedFilter;

  const back = el('button', { className: 'back-button', text: '◀ 메인', attrs: { type: 'button' } });
  back.addEventListener('click', () => goTo('mainMenu'));

  const count = el('p', { className: 'collection__count', attrs: { role: 'status', 'aria-live': 'polite' } });
  const grid = el('ul', { className: 'collection__grid', attrs: { 'aria-label': '카드 목록' } });
  const toolbar = createToolbar(data, filter, () => {
    savedFilter = filter;
    drawGrid();
  });

  const ownedIds = new Set(getOwnedCards().map((card) => card.cardId));

  function drawGrid() {
    // 성장이 반영된 카드로 정렬 · 표시한다 (v0.65)
    const cards = filterCards(data.cards.map((card) => getEffectiveCard(card.cardId)), data, filter, ownedIds);
    count.textContent = `보유 ${ownedIds.size} / ${data.cards.length}장 · 지금 보이는 카드 ${cards.length}장`;
    if (!cards.length) {
      grid.replaceChildren(el('li', { className: 'collection__empty', text: '조건에 맞는 카드가 없어요. 검색어나 필터를 바꿔 보세요.' }));
      return;
    }
    grid.replaceChildren(...cards.map((card) => {
      const owned = ownedIds.has(card.cardId);
      const button = createCardView(card, data, { size: 'md', tag: 'button' });
      button.setAttribute('aria-label', `${describeCard(card, data)}${owned ? '' : ', 미보유'}. 눌러서 상세 보기`);
      button.addEventListener('click', () => openCardDetail(card.cardId, data, drawGrid));
      return el('li', { className: owned ? 'collection__item' : 'collection__item collection__item--missing' }, [
        button,
        owned ? null : el('span', { className: 'collection__missing pixel', text: '미보유' })
      ].filter(Boolean));
    }));
  }

  drawGrid();

  return el('main', { className: 'collection' }, [
    el('header', { className: 'lineup__header' }, [
      back,
      el('h1', { className: 'lineup__title', text: '컬렉션' }),
      el('p', { className: 'lineup__hint', text: '카드를 누르면 상세 정보를 볼 수 있어요. 미보유 카드는 팩 상점에서 얻을 수 있어요.' })
    ]),
    el('div', { className: 'collection__body' }, [toolbar, count, grid])
  ]);
}

// ---------- 검색 · 필터 · 정렬 도구 줄 ----------
function createToolbar(data, filter, onChange) {
  const search = el('input', {
    className: 'collection__search',
    attrs: {
      type: 'search',
      placeholder: '이름 · 시즌 · 팀 검색 (예: 커리, curry, 2016, MVP)',
      'aria-label': '카드 검색',
      value: filter.query
    }
  });
  search.addEventListener('input', () => {
    filter.query = search.value;
    onChange();
  });

  const positionChips = createChipGroup('포지션', ['ALL', ...data.config.positions], filter.position, (value) => {
    filter.position = value;
    onChange();
  });
  const ownedChips = createChipGroup('보유', ['ALL', 'OWNED', 'MISSING'], filter.owned, (value) => {
    filter.owned = value;
    onChange();
  }, { OWNED: '보유', MISSING: '미보유' });
  const rarityChips = createChipGroup('희귀도', ['ALL', ...data.config.rarities], filter.rarity, (value) => {
    filter.rarity = value;
    onChange();
  });

  const sort = el('select', { className: 'collection__sort', attrs: { 'aria-label': '정렬' } },
    SORT_OPTIONS.map((option) => el('option', {
      text: option.label,
      attrs: { value: option.id, selected: option.id === filter.sort }
    }))
  );
  sort.addEventListener('change', () => {
    filter.sort = sort.value;
    onChange();
  });

  const reset = el('button', { className: 'chip-button', text: '초기화', attrs: { type: 'button' } });
  reset.addEventListener('click', () => {
    Object.assign(filter, createDefaultFilter());
    search.value = '';
    sort.value = filter.sort;
    positionChips.select(filter.position);
    rarityChips.select(filter.rarity);
    ownedChips.select(filter.owned);
    onChange();
  });

  return el('section', { className: 'collection__toolbar', attrs: { 'aria-label': '검색과 필터' } }, [
    el('div', { className: 'collection__row' }, [search, sort, reset]),
    positionChips.element,
    rarityChips.element,
    ownedChips.element
  ]);
}

/**
 * 하나만 고를 수 있는 버튼 묶음.
 * @returns {{ element: HTMLElement, select: (value: string) => void }}
 */
function createChipGroup(label, values, current, onSelect, labels = {}) {
  const buttons = values.map((value) => {
    const button = el('button', {
      className: `chip-button${value === 'ALL' ? '' : ` chip-button--${value.toLowerCase()}`}`,
      text: value === 'ALL' ? '전체' : (labels[value] ?? value),
      attrs: { type: 'button', 'aria-pressed': value === current ? 'true' : 'false' }
    });
    button.addEventListener('click', () => {
      select(value);
      onSelect(value);
    });
    return button;
  });

  function select(value) {
    buttons.forEach((button, index) => {
      button.setAttribute('aria-pressed', values[index] === value ? 'true' : 'false');
    });
  }

  const element = el('div', { className: 'chip-group', attrs: { role: 'group', 'aria-label': label } }, [
    el('span', { className: 'chip-group__label', text: label }),
    ...buttons
  ]);
  return { element, select };
}
