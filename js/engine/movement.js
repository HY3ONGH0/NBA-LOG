// =========================================
// movement.js : 코트 위 자리 · 수비와의 거리(오픈) · 공 없는 선수 움직임 (v1.06, 순수 함수)
//
// match.spots = { PG: 'top', SG: 'wingTop', ... }  공격 팀 선수가 서 있는 자리 (data/match.json court.zones)
// match.open  = { PG: 0, ... }  -1 타이트 · 0 보통 · 1 오픈 · 2 와이드 오픈
// 이 파일의 함수 중 이름이 apply / move로 시작하는 것은 넘겨받은 match를 직접 바꾼다.
// (match.js에서 이미 복사한 경기 상태에만 쓴다)
// =========================================

const OPEN_MIN = -1;
const OPEN_MAX = 2;

export function zoneOf(match, rules, slot) {
  return rules.court.zones[match.spots?.[slot]];
}

export function areaOf(match, rules, slot) {
  return zoneOf(match, rules, slot)?.area ?? 'three';
}

export function openOf(match, slot) {
  return match.open?.[slot] ?? 0;
}

export function openInfo(match, rules, slot) {
  return rules.openness.levels[String(openOf(match, slot))];
}

/** 공격이 시작될 때: 기본 대형, 모두 '보통' */
export function applyFormation(match, rules) {
  match.spots = { ...rules.court.formation };
  match.open = {};
  for (const slot of Object.keys(match.spots)) match.open[slot] = 0;
  match.inPaint = false;
}

export function setOpen(match, slot, level) {
  match.open = { ...match.open, [slot]: clampOpen(level) };
}

/** slot을 zoneId로 옮긴다. 그 자리에 누가 있으면 서로 자리를 바꾼다. */
export function applySpot(match, slot, zoneId) {
  const spots = { ...match.spots };
  const occupant = Object.keys(spots).find((s) => s !== slot && spots[s] === zoneId);
  if (occupant) spots[occupant] = spots[slot];
  spots[slot] = zoneId;
  match.spots = spots;
}

/** 지금 비어 있는 자리 (area로 거를 수 있다) */
export function freeZones(match, rules, areas = null) {
  const used = new Set(Object.values(match.spots ?? {}));
  return Object.entries(rules.court.zones)
    .filter(([id, zone]) => !used.has(id) && (!areas || areas.includes(zone.area)))
    .map(([id]) => id);
}

/** 선수 특성: 슈터 · 빅맨 · 그 밖 (움직일 자리를 고를 때 쓴다) */
export function roleOf(member, rules) {
  const s = member.stats;
  const mv = rules.movement;
  const big = ['PF', 'C'].includes(member.player.positions.main);
  if (big) return s.THREE >= mv.stretchThree ? 'stretch' : 'big';
  if (s.THREE >= mv.shooterThree) return 'shooter';
  return 'wing';
}

const PREFERRED_AREAS = {
  shooter: ['three'],
  stretch: ['three', 'mid'],
  big: ['post', 'mid'],
  wing: ['three', 'mid']
};

/**
 * 공 없는 선수들이 빈 곳을 찾아 움직인다. (행동이 끝날 때마다)
 * 움직인 선수는 수비를 떨쳐 낼 기회(오픈)를 얻고, 가만히 있던 선수는 수비가 다시 붙는다.
 * exclude: 이번에 움직이지 않을 선수 (방금 전술로 자리를 잡은 선수)
 * @returns {string[]} 움직인 선수들
 */
export function moveOffBall(match, rules, rng, exclude = []) {
  const mv = rules.movement;
  const offense = match.teams[match.offense];
  const defense = match.teams[match.offense === 'home' ? 'away' : 'home'];
  const moved = [];
  for (const slot of Object.keys(offense.roster)) {
    if (slot === match.ball || exclude.includes(slot)) continue;
    const member = offense.roster[slot];
    const defender = defense.roster[slot];
    const chance = mv.moveChance + (member.stats.SPEED - 75) * mv.moveSpeedFactor;
    if (rng.next() * 100 >= chance) {
      // 가만히 있으면 수비가 다시 가까이 붙는다
      const level = openOf(match, slot);
      setOpen(match, slot, level > 0 ? level - 1 : level < 0 ? 0 : 0);
      continue;
    }
    // 어디로 갈까: 빠른 선수는 가끔 골밑으로 컷, 아니면 특성에 맞는 빈자리
    const cut = mv.cutChance + (member.stats.SPEED - 75) * mv.cutSpeedFactor;
    let target = null;
    if (areaOf(match, rules, match.ball) !== 'rim' && freeZones(match, rules, ['rim']).length && rng.next() * 100 < cut) {
      target = 'rim';
    } else {
      const options = freeZones(match, rules, PREFERRED_AREAS[roleOf(member, rules)]).filter((id) => rules.court.zones[id].area !== 'rim');
      if (options.length) target = rng.pick(options);
    }
    if (!target) continue;
    applySpot(match, slot, target);
    moved.push(slot);
    // 움직이면서 수비를 떨쳐 냈나: 내 SPEED vs 수비 PER_DEF
    const openChance = clamp(mv.openBase + (member.stats.SPEED - defender.stats.PER_DEF) * mv.openFactor, mv.openMin, mv.openMax);
    if (rng.next() * 100 < openChance) setOpen(match, slot, rng.next() * 100 < mv.wideOpenChance ? 2 : 1);
    else setOpen(match, slot, 0);
  }
  return moved;
}

/** 돌파 성공: 수비가 골밑으로 몰리면서 밖에 있던 동료가 오픈된다 (드라이브 앤 킥) */
export function applyCollapse(match, rules, rng) {
  for (const slot of Object.keys(match.spots)) {
    if (slot === match.ball) continue;
    const area = areaOf(match, rules, slot);
    if ((area === 'three' || area === 'mid') && rng.next() * 100 < rules.movement.collapseChance) {
      setOpen(match, slot, openOf(match, slot) + 1);
    }
  }
}

/** 아이솔레이션: 나머지 선수들은 코너 · 윙으로 비켜 준다 */
export function applyClearOut(match, rules) {
  const outside = ['cornerTop', 'cornerBottom', 'wingTop', 'wingBottom', 'top'];
  for (const slot of Object.keys(match.spots)) {
    if (slot === match.ball) continue;
    if (rules.court.zones[match.spots[slot]].area === 'three') continue;
    const free = outside.find((id) => !Object.values(match.spots).includes(id));
    if (free) applySpot(match, slot, free);
  }
}

/** 비어 있는 3점 자리 중 가장 앞(목록 순서)인 곳 */
export function firstFree(match, rules, area) {
  return freeZones(match, rules, [area])[0] ?? null;
}

function clampOpen(level) {
  return Math.max(OPEN_MIN, Math.min(OPEN_MAX, level));
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
