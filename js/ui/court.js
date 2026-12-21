// =========================================
// court.js : 경기 화면의 반코트 + 도트 선수 10명 + 공
// 공격 팀은 오른쪽 골대를 향해 서고, 수비 팀은 그 앞을 막는다.
// v1.06: 선수는 엔진이 정한 자리(match.spots)에 서고, 오픈인 선수에게는 OPEN 표시가 붙는다.
// =========================================
import { el } from './dom.js';
import { createSprite } from './sprite.js';
import { findStar, leftOpenSlot } from '../engine/defense.js';
import { isHot, isCold } from '../engine/flow.js';
import { staminaOf, tierOf } from '../engine/stamina.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// v1.06부터 공격 선수 자리는 data/match.json의 court.zones에서 온다. (x · y = 코트 너비 · 높이 %, 선수 머리 위치)
// 자리 정보가 없을 때(예전 상태)만 쓰는 기본 자리
const FALLBACK_SPOTS = {
  PG: { x: 60, y: 36 },
  SG: { x: 70, y: 4 },
  SF: { x: 70, y: 66 },
  PF: { x: 88, y: 54 },
  C: { x: 88, y: 18 }
};
export const PAINT_SPOT = { x: 88, y: 41 }; // 돌파에 성공하면 이 자리로 (골밑 자리의 손 위치)
export const LAYUP_SPOT = { x: 91, y: 46 }; // 레이업 올라가는 자리 (애니메이션용, v1.05)
export const RIM_SPOT = { x: 96, y: 50 }; // 골대 (코트 선 SVG의 림 위치와 같다)
const RIM_TOKEN = { x: 93, y: 38 };       // 수비수가 지키는 쪽 (림 앞, 선수 머리 기준)
const OPEN_BADGES = { '-1': { text: 'TIGHT', tone: 'tight' }, 1: { text: 'OPEN', tone: 'open' }, 2: { text: 'WIDE OPEN', tone: 'wide' } };

/**
 * 선수 10명의 화면 자리 (v1.06)
 * 수비수는 공격수와 림 사이에 서고, 공격수가 오픈일수록 멀리 떨어져 있다.
 * v1.07: 수비 작전에 따라 간격이 바뀌고 (압박: 바짝, 골밑 사수: 밖은 멀리), 더블팀이면 한 명이 에이스에게 붙는다.
 *        속공이면 수비수들이 아직 뒤에서 달려오는 중이다.
 * @returns {{ offense: Object<string,{x:number,y:number}>, defense: Object<string,{x:number,y:number}> }}
 */
export function courtLayout(match, rules) {
  const zones = rules?.court?.zones ?? {};
  const gaps = rules?.court?.defenseGap ?? {};
  const offense = {};
  const defense = {};
  for (const slot of Object.keys(match.teams[match.offense].roster)) {
    const zone = zones[match.spots?.[slot]];
    const spot = zone ? { x: zone.x, y: zone.y } : FALLBACK_SPOTS[slot] ?? { x: 70, y: 40 };
    offense[slot] = spot;
    const scheme = rules?.defenseSchemes?.[match.scheme];
    let gap = gaps[String(match.open?.[slot] ?? 0)] ?? 0.2;
    if (slot === match.ball && scheme?.gap?.handler) gap += scheme.gap.handler;
    if (zone?.area === 'three' && slot !== match.ball && scheme?.gap?.perimeter) gap += scheme.gap.perimeter;
    gap = Math.max(0.02, Math.min(0.8, gap));
    const dx = RIM_TOKEN.x - spot.x;
    const dy = RIM_TOKEN.y - spot.y;
    // 골밑처럼 림에 아주 가까우면 옆에 붙어 선다
    const near = Math.hypot(dx, dy) < 8;
    defense[slot] = {
      x: Math.min(97, near ? spot.x + 4 : spot.x + dx * gap + 2),
      y: Math.min(80, near ? spot.y + 6 : spot.y + dy * gap + 4)
    };
    if (match.fastBreak) defense[slot] = { x: Math.max(30, spot.x - 14), y: defense[slot].y };
  }
  // 더블팀: 비워 둔 선수의 수비수가 에이스 옆으로 간다
  if (match.scheme === 'double') {
    const team = match.teams[match.offense];
    const star = findStar(team);
    const helper = leftOpenSlot(team, star);
    defense[helper] = { x: Math.min(97, offense[star].x + 5), y: Math.max(0, offense[star].y - 4) };
  }
  return { offense, defense };
}

/**
 * @param {object} match
 * @param {object} rules - data/match.json (선수 자리 · 오픈 정도를 그릴 때 씀)
 */
export function createCourt(match, rules) {
  const court = el('div', { className: 'court', attrs: { role: 'img', 'aria-label': describeCourt(match, rules) } }, [createCourtLines()]);
  const offense = match.offense;
  const defense = offense === 'home' ? 'away' : 'home';
  const layout = courtLayout(match, rules);

  watchCourtSize(court);
  // 이번 공격에 액티브 스킬을 켠 선수 (v1.1)
  const skillOn = (token, side, slot) => {
    const active = (match.activeSkills ?? []).filter((a) => a.side === side && a.slot === slot);
    if (!active.length || match.finished) return;
    const names = active.map((a) => rules.skills?.[a.skillId]?.name ?? a.skillId).join(', ');
    token.classList.add('token--skill');
    token.append(el('span', { className: 'token__skill', text: '✦', attrs: { title: `스킬 사용 중: ${names}` } }));
  };
  // 선수 체력 (v1.3): 이름표 아래 작은 막대
  const staminaFor = (side, slot) => {
    if (!rules?.stamina) return null;
    const value = staminaOf(match, rules, side, match.teams[side].roster[slot]);
    return { value, tone: tierOf(rules, value).tone, label: tierOf(rules, value).label };
  };
  for (const slot of Object.keys(layout.offense)) {
    const hasBall = slot === match.ball;
    const defender = createToken(match.teams[defense], slot, layout.defense[slot], false, staminaFor(defense, slot));
    defender.classList.add('token--def');
    if (hasBall) defender.classList.add('token--onball');
    skillOn(defender, defense, slot);
    court.append(defender);
    const token = createToken(match.teams[offense], slot, layout.offense[slot], hasBall, staminaFor(offense, slot));
    if (!match.finished && isHot(match, rules, offense, slot)) {
      token.classList.add('token--hot');
      token.append(el('span', { className: 'token__hot', text: 'HOT', attrs: { title: '핫핸드: 연속 성공 중' } }));
    } else if (!match.finished && isCold(match, rules, offense, slot)) {
      // 콜드핸드 (v1.4)
      token.classList.add('token--cold');
      token.append(el('span', { className: 'token__cold', text: 'COLD', attrs: { title: '콜드핸드: 연속 실패 중' } }));
    }
    const badge = OPEN_BADGES[match.open?.[slot] ?? 0];
    if (badge && !match.finished) {
      token.append(el('span', { className: `token__open token__open--${badge.tone}`, text: badge.text }));
    }
    skillOn(token, offense, slot);
    court.append(token);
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

function createToken(team, slot, spot, hasBall, stamina = null) {
  const member = team.roster[slot];
  const lastName = member.player.name.split(' ').slice(-1)[0].toUpperCase();
  const token = el('div', {
    className: `token token--${team.side}${hasBall ? ' token--ball' : ''}`,
    attrs: { 'data-side': team.side, 'data-slot': slot, style: `left:${spot.x}%;top:${spot.y}%;--jersey:${team.color};--trim:${team.trim}` }
  }, [
    el('span', { className: 'token__shadow', attrs: { 'aria-hidden': 'true' } }),
    createSprite(member.player.look, { px: 2, jersey: team.color, trim: team.trim, label: member.player.nameKo }),
    el('span', { className: 'token__tag num', text: lastName.slice(0, 8) }),
    stamina ? el('span', { className: `token__stamina st--${stamina.tone}`, attrs: { title: `체력 ${Math.round(stamina.value)} · ${stamina.label}` } }, [
      el('span', { attrs: { style: `width:${Math.round(stamina.value)}%` } })
    ]) : null
  ].filter(Boolean));
  if (hasBall) token.append(el('span', { className: 'token__ball', attrs: { 'aria-hidden': 'true' } }));
  return token;
}

function describeCourt(match, rules) {
  const team = match.teams[match.offense];
  const holder = team.roster[match.ball].player.nameKo;
  const zone = rules?.court?.zones?.[match.spots?.[match.ball]];
  const open = Object.entries(match.open ?? {}).filter(([, level]) => level > 0).map(([slot]) => team.roster[slot].player.nameKo);
  return `${team.nameKo ?? team.name} 공격 · ${holder} ${zone ? zone.label : ''} 공 소유${open.length ? ` · 오픈: ${open.join(', ')}` : ''}`;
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
