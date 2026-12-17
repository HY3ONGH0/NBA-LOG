// =========================================
// cardView.js : 선수 카드 한 장을 그린다.
// 크기는 글자 크기(em) 하나로 조절한다: size 'sm' | 'md' | 'lg'
// =========================================
import { el } from './dom.js';
import { getCardOvr } from '../engine/ovr.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
// 기본 이미지: 검은 실루엣 (선수 사진은 v2.1에서 직접 넣을 수 있게 할 예정)
const SILHOUETTE_PATH = 'M56 6c17 0 28 13 28 30 0 13-6 23-14 28v6c22 4 38 18 42 40v14H0v-14c4-22 20-36 42-40v-6c-8-5-14-15-14-28C28 19 39 6 56 6z';

/**
 * 카드 요소를 만든다.
 * @param {object} card - cards.json의 카드
 * @param {object} data - 불러온 게임 데이터
 * @param {{ size?: 'sm'|'md'|'lg', tag?: string }} options
 *   tag: 'div'(기본) 또는 'button'. 버튼 안에 넣을 때는 'span'을 쓴다.
 */
export function createCardView(card, data, { size = 'md', tag = 'div' } = {}) {
  const player = data.playersById[card.playerId];
  const team = data.franchisesById[card.team];
  const ovr = getCardOvr(card, player, data.config);
  const rarity = card.rarity.toLowerCase();
  const growth = card.growth ?? null; // 보유한 카드만 성장 정보가 있다 (v0.65)
  const stage = growth ? growth.stage.id : 'base';

  const root = el(tag, {
    className: `card card--${size} card--${rarity} card--stage-${stage}`,
    attrs: {
      style: `--team:${team.color};--trim:${team.trim}`,
      'data-card-id': card.cardId
    }
  });
  if (tag === 'button') root.type = 'button';

  const photo = el('span', { className: 'card__photo' }, [
    createSilhouette(),
    el('span', { className: 'card__ovr-box' }, [
      el('span', { className: 'card__ovr pixel', text: String(ovr) }),
      el('span', { className: 'card__pos pixel', text: player.positions.main })
    ]),
    el('span', { className: 'card__cost pixel', attrs: { title: '코스트' } }, [
      el('span', { text: String(card.cost) })
    ]),
    stage === 'base' ? null : el('span', { className: 'card__stage pixel', text: growth.stage.label })
  ].filter(Boolean));

  const plate = el('span', { className: 'card__plate' }, [
    el('span', { className: 'card__name', text: player.nameKo }),
    el('span', { className: 'card__name-en pixel', text: player.name.toUpperCase() }),
    el('span', { className: 'card__team' }, [
      el('span', { className: 'card__swatch', attrs: { 'aria-hidden': 'true' } }),
      el('span', { className: 'card__team-text', text: `${team.city} · ${card.season}` })
    ]),
    el('span', { className: 'card__foot' }, [
      el('span', { className: 'card__label', text: card.label }),
      el('span', { className: 'card__rarity pixel', text: growth?.ex ? 'EX' : card.rarity.toUpperCase() })
    ]),
    growth ? createGrowthLine(growth, data.growth.maxBreakthrough) : null
  ].filter(Boolean));

  root.append(photo, plate);
  return root;
}

/** 레벨 + 한계 돌파 칸 (보유 카드만) */
function createGrowthLine(growth, maxBreakthrough) {
  const pips = [];
  for (let i = 0; i < maxBreakthrough; i += 1) {
    pips.push(el('span', { className: i < growth.breakthrough ? 'card__pip card__pip--on' : 'card__pip' }));
  }
  return el('span', { className: 'card__growth' }, [
    el('span', { className: 'card__level pixel', text: `LV ${growth.level}` }),
    el('span', { className: 'card__pips', attrs: { 'aria-hidden': 'true' } }, pips)
  ]);
}

/** 카드를 글로 설명한 문장 (스크린 리더용 aria-label) */
export function describeCard(card, data) {
  const player = data.playersById[card.playerId];
  const ovr = getCardOvr(card, player, data.config);
  const growth = card.growth ? `, 레벨 ${card.growth.level}, 한계 돌파 ${card.growth.breakthrough}${card.growth.ex ? ', EX' : ''}` : '';
  return `${player.nameKo} ${card.season} ${card.label}, ${card.rarity}, OVR ${ovr}, 코스트 ${card.cost}${growth}`;
}

function createSilhouette() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 112 124');
  svg.setAttribute('class', 'card__silhouette');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', SILHOUETTE_PATH);
  svg.append(path);
  return svg;
}
