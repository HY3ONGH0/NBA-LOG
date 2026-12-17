// =========================================
// packOpening.js : 팩 개봉 연출
// 카드는 이미 저장된 뒤에 연출만 보여 준다. 뒷면 카드를 눌러 한 장씩 뒤집는다.
// =========================================
import { el } from './dom.js';
import { createCardView, describeCard } from './cardView.js';
import { getEffectiveCard } from '../core/state.js';

/**
 * @param {object} pack - 연 팩
 * @param {{cardId:string, isNew:boolean, shard:number}[]} results
 * @param {object} data
 */
export function openPackOpening(pack, results, data) {
  const opener = document.activeElement;
  const highlight = new Set(data.config.highlightRarities);
  let revealed = 0;

  const banner = el('p', { className: 'opening__banner', attrs: { role: 'status', 'aria-live': 'polite' } });
  const closeButton = el('button', { className: 'menu-button opening__close', text: '확인', attrs: { type: 'button' } });
  const revealAll = el('button', { className: 'chip-button opening__all', text: '모두 뒤집기', attrs: { type: 'button' } });

  const slots = results.map((result, index) => {
    const card = data.cardsById[result.cardId];
    const isSpecial = highlight.has(card.rarity);
    const back = el('button', {
      className: `opening__back${isSpecial ? ' opening__back--special' : ''}`,
      attrs: { type: 'button', 'aria-label': `${index + 1}번째 카드 뒤집기` }
    }, [el('span', { className: 'pixel', text: '?' })]);

    const slot = el('li', { className: 'opening__slot' }, [back]);
    back.addEventListener('click', () => reveal(slot, result, card, isSpecial));
    return slot;
  });

  function reveal(slot, result, card, isSpecial) {
    if (slot.dataset.revealed) return;
    slot.dataset.revealed = 'true';
    revealed += 1;
    const front = createCardView(getEffectiveCard(card.cardId), data, { size: 'md' });
    front.setAttribute('aria-label', describeCard(card, data));
    const tag = result.isNew
      ? el('span', { className: 'opening__tag opening__tag--new pixel', text: 'NEW' })
      : el('span', { className: 'opening__tag pixel', text: `중복 · SHARD +${result.shard}` });
    slot.replaceChildren(el('div', { className: `opening__front${isSpecial ? ' opening__front--special' : ''}` }, [front, tag]));
    if (isSpecial) {
      banner.textContent = `${card.rarity.toUpperCase()}! ${data.playersById[card.playerId].nameKo}`;
      banner.className = `opening__banner opening__banner--show opening__banner--${card.rarity.toLowerCase()}`;
    }
    if (revealed === results.length) {
      revealAll.disabled = true;
      closeButton.focus();
    }
  }

  revealAll.addEventListener('click', () => {
    slots.forEach((slot, index) => {
      const result = results[index];
      const card = data.cardsById[result.cardId];
      reveal(slot, result, card, highlight.has(card.rarity));
    });
  });

  const dialog = el('section', {
    className: 'opening',
    attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': `${pack.nameKo} 개봉` }
  }, [
    el('p', { className: 'opening__kicker pixel', text: pack.name.toUpperCase() }),
    el('h2', { className: 'opening__title', text: '카드를 눌러 뒤집어 보세요' }),
    banner,
    el('ul', { className: 'opening__cards' }, slots),
    el('div', { className: 'opening__actions' }, [revealAll, closeButton])
  ]);
  const backdrop = el('div', { className: 'modal-backdrop opening-backdrop' }, [dialog]);

  function close() {
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    if (opener && document.body.contains(opener)) opener.focus();
  }
  function onKeyDown(event) {
    if (event.key === 'Escape') close();
  }
  closeButton.addEventListener('click', close);
  document.addEventListener('keydown', onKeyDown);
  document.body.append(backdrop);
  slots[0].querySelector('button').focus();
}
