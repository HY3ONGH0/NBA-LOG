// =========================================
// court.js : 경기 화면의 반코트 + 도트 선수 10명 + 공
// 공격 팀은 오른쪽 골대를 향해 서고, 수비 팀은 그 앞을 막는다.
// =========================================
import { el } from './dom.js';
import { createSprite } from './sprite.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// 공격 위치 (코트 너비 · 높이에 대한 %)
const OFFENSE_SPOTS = {
  PG: { x: 58, y: 44 },
  SG: { x: 74, y: 8 },
  SF: { x: 76, y: 76 },
  PF: { x: 86, y: 62 },
  C: { x: 86, y: 22 }
};
export const PAINT_SPOT = { x: 84, y: 42 }; // 돌파에 성공하면 이 자리로
export const LAYUP_SPOT = { x: 91, y: 46 }; // 레이업 올라가는 자리 (애니메이션용, v1.05)
export const RIM_SPOT = { x: 96, y: 50 }; // 골대 (코트 선 SVG의 림 위치와 같다)
const DEFENSE_SHIFT = { x: 5, y: 6 };

/**
 * @param {object} match
 */
export function createCourt(match) {
  const court = el('div', { className: 'court', attrs: { role: 'img', 'aria-label': describeCourt(match) } }, [createCourtLines()]);
  const offense = match.offense;
  const defense = offense === 'home' ? 'away' : 'home';

  watchCourtSize(court);
  for (const [slot, spot] of Object.entries(OFFENSE_SPOTS)) {
    const hasBall = slot === match.ball;
    const offenseSpot = hasBall && match.inPaint ? PAINT_SPOT : spot;
    court.append(createToken(match.teams[offense], slot, offenseSpot, hasBall));
    const defenseSpot = { x: offenseSpot.x + DEFENSE_SHIFT.x, y: Math.min(80, offenseSpot.y + DEFENSE_SHIFT.y) };
    court.append(createToken(match.teams[defense], slot, defenseSpot, false));
  }
  return court;
}

/**
 * 코트 크기에 맞춰 선수 크기를 바꾼다. (v1.05: 크롬북 · 패드처럼 화면이 작아도 선수끼리 겹치지 않게)
 * 기준: 코트 너비 920px일 때 1배 (작아도 0.62배까지만)
 */
function watchCourtSize(court) {
  if (typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(([entry]) => {
    const scale = Math.min(1.4, Math.max(0.62, entry.contentRect.width / 920));
    court.style.setProperty('--token-scale', scale.toFixed(3));
  });
  observer.observe(court);
}

function createToken(team, slot, spot, hasBall) {
  const member = team.roster[slot];
  const lastName = member.player.name.split(' ').slice(-1)[0].toUpperCase();
  const token = el('div', {
    className: `token token--${team.side}${hasBall ? ' token--ball' : ''}`,
    attrs: { 'data-side': team.side, 'data-slot': slot, style: `left:${spot.x}%;top:${spot.y}%;--jersey:${team.color};--trim:${team.trim}` }
  }, [
    el('span', { className: 'token__shadow', attrs: { 'aria-hidden': 'true' } }),
    createSprite(member.player.look, { px: 2, jersey: team.color, trim: team.trim, label: member.player.nameKo }),
    el('span', { className: 'token__tag num', text: lastName.slice(0, 8) })
  ]);
  if (hasBall) token.append(el('span', { className: 'token__ball', attrs: { 'aria-hidden': 'true' } }));
  return token;
}

function describeCourt(match) {
  const team = match.teams[match.offense];
  const holder = team.roster[match.ball].player.nameKo;
  return `${team.nameKo ?? team.name} 공격 · ${holder} 공 소유${match.inPaint ? ' · 골밑' : ''}`;
}

function createCourtLines() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'court__lines');
  svg.setAttribute('viewBox', '0 0 880 290');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const shapes = [
    ['line', { x1: 20, y1: 0, x2: 20, y2: 290 }],
    ['circle', { cx: 20, cy: 145, r: 50 }],
    ['path', { d: 'M880 35 L650 35 A215 215 0 0 0 650 255 L880 255' }],
    ['rect', { x: 700, y: 95, width: 180, height: 100 }],
    ['circle', { cx: 700, cy: 145, r: 45 }],
    ['circle', { cx: 845, cy: 145, r: 10, class: 'court__rim' }]
  ];
  for (const [tag, attrs] of shapes) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attrs)) shape.setAttribute(name, value);
    svg.append(shape);
  }
  return svg;
}
