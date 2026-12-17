// =========================================
// packs.js : 팩 개봉 계산 (DOM 접근 없음, 순수 함수)
// 화면에 보여 주는 확률(packs.json의 rates)과 실제로 뽑는 확률은 같은 값을 쓴다.
// =========================================
import { createRng, hashSeed } from '../core/rng.js';

/**
 * 팩을 살 수 있는지.
 * @returns {{ ok:boolean, reason:string }}
 */
export function canBuyPack(pack, coin) {
  if (pack.readyIn) return { ok: false, reason: `준비 중 · ${pack.readyIn}` };
  if (coin < pack.price) return { ok: false, reason: `코인이 ${pack.price - coin} 부족해요` };
  return { ok: true, reason: '' };
}

/**
 * 팩에서 나올 카드를 뽑는다. 같은 seed + 같은 개봉 번호면 항상 같은 결과.
 * 1) 희귀도를 rates 비율로 뽑고  2) 그 희귀도 카드 중에서 같은 확률로 한 장 고른다.
 * @param {object} pack - packs.json의 팩
 * @param {object[]} cards - 전체 카드
 * @param {number} seed - 저장 데이터의 seed
 * @param {number} openIndex - 몇 번째로 여는 팩인지 (packsOpened)
 * @returns {string[]} cardId 목록
 */
export function rollPack(pack, cards, seed, openIndex) {
  const rng = createRng(hashSeed(seed, 'pack', pack.packId, openIndex));
  const byRarity = groupByRarity(getPackPool(pack, cards));
  const rates = {};
  for (const [rarity, rate] of Object.entries(pack.rates)) {
    if (rate > 0 && byRarity[rarity]?.length) rates[rarity] = rate;
  }
  const result = [];
  for (let i = 0; i < pack.cardCount; i += 1) {
    const rarity = rng.weighted(rates);
    result.push(rng.pick(byRarity[rarity]).cardId);
  }
  return result;
}

/**
 * 뽑은 카드를 컬렉션에 넣는다. 원래 컬렉션은 바꾸지 않고 새 컬렉션을 돌려준다.
 * - 처음 얻은 카드: 새 카드
 * - 이미 있는 카드: dupes(중복 수) +1, 희귀도에 따라 Shard 획득
 * @returns {{ collection: object, results: {cardId:string, isNew:boolean, shard:number}[] }}
 */
export function applyPackCards(collection, cardIds, data, createCardEntry) {
  const cards = { ...collection.cards };
  let shard = collection.shard;
  const results = [];
  for (const cardId of cardIds) {
    const card = data.cardsById[cardId];
    if (cards[cardId]) {
      const gained = data.config.economy.shardPerDuplicate[card.rarity] ?? 0;
      cards[cardId] = { ...cards[cardId], dupes: cards[cardId].dupes + 1 };
      shard += gained;
      results.push({ cardId, isNew: false, shard: gained });
    } else {
      cards[cardId] = createCardEntry();
      results.push({ cardId, isNew: true, shard: 0 });
    }
  }
  return { collection: { ...collection, cards, shard }, results };
}

/**
 * 화면 표시용: 희귀도별 확률과, 그 희귀도 안에서 카드 한 장의 확률.
 * @returns {{ rarity:string, rate:number, cardCount:number, perCard:number }[]}
 */
export function describeRates(pack, cards, rarities) {
  const byRarity = groupByRarity(getPackPool(pack, cards));
  return rarities
    .filter((rarity) => pack.rates[rarity] > 0)
    .map((rarity) => {
      const cardCount = byRarity[rarity]?.length ?? 0;
      const rate = pack.rates[rarity];
      return { rarity, rate, cardCount, perCard: cardCount ? rate / cardCount : 0 };
    });
}

/**
 * 이 팩에서 나올 수 있는 카드 목록. (v0.6 시즌 팩)
 * cardFilter.fromYear ~ toYear: 시즌 시작 연도로 고른다. 예: 2015-16 → 2015
 */
export function getPackPool(pack, cards) {
  const filter = pack.cardFilter;
  if (!filter) return cards;
  return cards.filter((card) => {
    const year = getSeasonStartYear(card.season);
    return year >= filter.fromYear && year <= filter.toYear;
  });
}

/** '2015-16' → 2015 */
export function getSeasonStartYear(season) {
  return Number(String(season).slice(0, 4));
}

function groupByRarity(cards) {
  const groups = {};
  for (const card of cards) {
    (groups[card.rarity] ||= []).push(card);
  }
  return groups;
}
