// =========================================
// wallet.js : Coin · Shard 표시 (메인 메뉴, 팩 상점에서 같이 씀)
// =========================================
import { el } from './dom.js';

/**
 * @param {{ coin:number, shard:number }} collection - 저장 데이터의 collection
 */
export function createWallet(collection) {
  return el('div', { className: 'main-menu__wallet', attrs: { 'aria-label': '재화' } }, [
    el('span', { className: 'chip', attrs: { title: 'Coin: 팩을 살 때 쓰는 게임 안 재화' } }, [
      el('span', { className: 'wallet__coin', attrs: { 'aria-hidden': 'true' } }),
      'Coin ',
      el('b', { className: 'pixel wallet__value', text: collection.coin.toLocaleString('ko-KR'), attrs: { 'data-wallet': 'coin' } })
    ]),
    el('span', { className: 'chip', attrs: { title: 'Shard: 중복 카드에서 얻는 성장 재료 (v0.65부터 사용)' } }, [
      el('span', { className: 'wallet__shard', attrs: { 'aria-hidden': 'true' } }),
      'Shard ',
      el('b', { className: 'pixel wallet__value', text: collection.shard.toLocaleString('ko-KR'), attrs: { 'data-wallet': 'shard' } })
    ])
  ]);
}
