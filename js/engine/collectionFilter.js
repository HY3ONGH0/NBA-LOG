// =========================================
// collectionFilter.js : 컬렉션 검색 · 필터 · 정렬 (DOM 접근 없음, 순수 함수)
// =========================================
import { getCardOvr } from './ovr.js';

// 정렬 방법. 화면의 선택 상자도 이 목록으로 만든다.
export const SORT_OPTIONS = [
  { id: 'ovrDesc', label: 'OVR 높은 순' },
  { id: 'rarityDesc', label: '희귀도 높은 순' },
  { id: 'costDesc', label: '코스트 높은 순' },
  { id: 'costAsc', label: '코스트 낮은 순' },
  { id: 'nameAsc', label: '이름 순 (같은 선수는 시즌 순)' },
  { id: 'seasonDesc', label: '시즌 최신 순' }
];

/** 기본 필터 값 */
export function createDefaultFilter() {
  return { query: '', position: 'ALL', rarity: 'ALL', owned: 'ALL', sort: 'ovrDesc' };
}

/**
 * 조건에 맞는 카드 목록을 돌려준다. 원래 배열은 바꾸지 않는다.
 * - query: 한글 이름, 영어 이름, 시즌, 라벨, 팀 도시에서 찾는다 (대소문자 · 띄어쓰기 무시)
 * - position: 주 포지션 또는 부 포지션이 맞으면 포함
 * - owned: 'ALL' | 'OWNED'(보유) | 'MISSING'(미보유)
 * @param {object[]} cards
 * @param {object} data
 * @param {{query:string, position:string, rarity:string, owned:string, sort:string}} filter
 * @param {Set<string>} [ownedIds] - 가지고 있는 cardId
 */
export function filterCards(cards, data, filter, ownedIds = new Set()) {
  const query = normalize(filter.query);
  const result = cards.filter((card) => {
    const player = data.playersById[card.playerId];
    if (filter.position !== 'ALL') {
      const positions = [player.positions.main, ...player.positions.sub];
      if (!positions.includes(filter.position)) return false;
    }
    if (filter.rarity !== 'ALL' && card.rarity !== filter.rarity) return false;
    if (filter.owned === 'OWNED' && !ownedIds.has(card.cardId)) return false;
    if (filter.owned === 'MISSING' && ownedIds.has(card.cardId)) return false;
    if (query) {
      const team = data.franchisesById[card.team];
      const haystack = normalize([player.nameKo, player.name, card.season, card.label, team.city].join(' '));
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
  return sortCards(result, data, filter.sort);
}

/** 정렬. 같은 값이면 OVR → 이름 순으로 순서를 고정한다. */
export function sortCards(cards, data, sortId) {
  const { config, playersById } = data;
  const info = new Map(cards.map((card) => {
    const player = playersById[card.playerId];
    return [card.cardId, {
      ovr: getCardOvr(card, player, config),
      rarity: config.rarities.indexOf(card.rarity),
      name: player.nameKo,
      season: Number(card.season.slice(0, 4))
    }];
  }));
  const byName = (a, b) => info.get(a.cardId).name.localeCompare(info.get(b.cardId).name, 'ko');
  const byOvr = (a, b) => info.get(b.cardId).ovr - info.get(a.cardId).ovr;

  const compare = {
    ovrDesc: (a, b) => byOvr(a, b) || byName(a, b),
    rarityDesc: (a, b) => info.get(b.cardId).rarity - info.get(a.cardId).rarity || byOvr(a, b) || byName(a, b),
    costDesc: (a, b) => b.cost - a.cost || byOvr(a, b) || byName(a, b),
    costAsc: (a, b) => a.cost - b.cost || byOvr(a, b) || byName(a, b),
    nameAsc: (a, b) => byName(a, b) || info.get(a.cardId).season - info.get(b.cardId).season,
    seasonDesc: (a, b) => info.get(b.cardId).season - info.get(a.cardId).season || byName(a, b)
  }[sortId] || ((a, b) => byOvr(a, b) || byName(a, b));

  return [...cards].sort(compare);
}

function normalize(text) {
  return String(text).toLowerCase().replace(/\s+/g, '');
}
