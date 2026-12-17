// =========================================
// shop.js : 팩 상점 화면 (팩 목록, 가격, 확률표, 구매)
// =========================================
import { el, withObjectParticle } from './dom.js';
import { getState, buyPack } from '../core/state.js';
import { canBuyPack, describeRates } from '../engine/packs.js';
import { createWallet } from './wallet.js';
import { openPackOpening } from './packOpening.js';

/**
 * @param {{ goTo: (screen: string) => void }} ctx
 */
export function renderShop({ goTo }) {
  const root = el('main', { className: 'shop' });
  const view = { message: '', tone: 'info' };

  function redraw() {
    const { data, save } = getState();
    const back = el('button', { className: 'back-button', text: '◀ 메인', attrs: { type: 'button' } });
    back.addEventListener('click', () => goTo('mainMenu'));

    root.replaceChildren(
      el('header', { className: 'lineup__header shop__header' }, [
        back,
        el('h1', { className: 'lineup__title', text: '팩 상점' }),
        el('p', { className: 'lineup__hint', text: '게임 안 Coin으로만 살 수 있어요. 실제 돈은 쓰지 않습니다.' }),
        createWallet(save.collection)
      ]),
      el('p', {
        className: `shop__message shop__message--${view.tone}`,
        text: view.message || '팩을 고르면 확률표를 확인한 뒤 열 수 있어요.',
        attrs: { role: 'status', 'aria-live': 'polite' }
      }),
      el('ul', { className: 'pack-list' }, data.packs.map((pack) => el('li', {}, [createPackPanel(pack, data, save, onBuy)])))
    );
  }

  function onBuy(pack) {
    const result = buyPack(pack.packId);
    if (!result.ok) {
      view.message = result.reason;
      view.tone = 'danger';
      redraw();
      return;
    }
    const newCount = result.results.filter((r) => r.isNew).length;
    const shard = result.results.reduce((sum, r) => sum + r.shard, 0);
    view.message = `${withObjectParticle(pack.nameKo)} 열었어요. 새 카드 ${newCount}장${shard ? ` · 중복으로 Shard +${shard}` : ''}`;
    view.tone = 'ok';
    redraw();
    openPackOpening(pack, result.results, getState().data);
  }

  redraw();
  return root;
}

function createPackPanel(pack, data, save, onBuy) {
  const check = canBuyPack(pack, save.collection.coin);
  const isSoon = Boolean(pack.readyIn);
  const button = el('button', {
    className: 'menu-button pack__buy',
    attrs: { type: 'button', disabled: !check.ok }
  }, [
    isSoon ? '준비 중' : `${pack.price.toLocaleString('ko-KR')} Coin`,
    el('span', { className: 'menu-button__tag', text: check.ok ? '열기 ▶' : check.reason })
  ]);
  button.addEventListener('click', () => onBuy(pack));

  const rates = describeRates(pack, data.cards, data.config.rarities);
  return el('article', { className: `pack pack--${pack.packId}${isSoon ? ' pack--soon' : ''}` }, [
    el('div', { className: 'pack__art', attrs: { 'aria-hidden': 'true' } }, [
      el('span', { className: 'pack__art-name pixel', text: pack.name.toUpperCase() }),
      el('span', { className: 'pack__art-count pixel', text: `×${pack.cardCount}` })
    ]),
    el('div', { className: 'pack__body' }, [
      el('h2', { className: 'pack__title', text: pack.nameKo }),
      el('p', { className: 'pack__desc', text: `${pack.description} · 카드 ${pack.cardCount}장` }),
      el('table', { className: 'rate-table' }, [
        el('caption', { text: '희귀도 확률 (카드 한 장마다)' }),
        el('thead', {}, [el('tr', {}, [
          el('th', { text: '희귀도', attrs: { scope: 'col' } }),
          el('th', { text: '확률', attrs: { scope: 'col' } }),
          el('th', { text: '카드 1장당', attrs: { scope: 'col' } })
        ])]),
        el('tbody', {}, rates.map((row) => el('tr', {}, [
          el('th', { className: `rate-table__rarity rate-table__rarity--${row.rarity.toLowerCase()}`, text: row.rarity, attrs: { scope: 'row' } }),
          el('td', { className: 'pixel', text: `${row.rate}%` }),
          el('td', { className: 'pixel', text: `${formatPercent(row.perCard)}%`, attrs: { title: `${row.rarity} 카드 ${row.cardCount}장 중 하나` } })
        ])))
      ]),
      button
    ])
  ]);
}

/** 1 이상은 소수 한 자리, 그 아래는 두 자리 */
function formatPercent(value) {
  return value >= 1 ? value.toFixed(1) : value.toFixed(2);
}
