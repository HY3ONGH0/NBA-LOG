// =========================================
// probability.js : 확률 엔진 (v0.8, DOM 접근 없음, 순수 함수)
//
// 확률 = 기본 확률 + 보정 합계
//   기본 확률 = base + (내 능력치 - 75) x perPoint
//   보정: 수비수, 포지션, 패스 직후(캐치 앤 슛), 돌파 성공 후 마무리, 공격 시간 압박
//   보정 합계는 ±25를 넘지 않고, 최종 확률은 5% ~ 95%
// 화면에 보이는 확률(breakdown 포함)과 판정에 쓰는 확률은 모두 이 파일 하나에서 나온다.
// 숫자는 모두 data/match.json의 probability에 있다.
// v1.07: 상대 수비 작전, 경기 흐름(런 · 핫핸드 · 속공)도 보정에 들어간다.
// v1.1: 스킬 보정 (skills.js 해석기, data/skills.json)
// v1.3: 체력 보정 (stamina.js: 지친 공격수는 -, 지친 수비수를 상대하면 +)
// v1.06: 코트 위 자리(area)에 따라 할 수 있는 슛이 달라지고, 수비와의 거리(오픈)가 확률에 들어간다.
//        전술(픽앤롤 등)도 같은 방식으로 확률을 계산한다.
// =========================================
import { areaOf, openInfo } from './movement.js';
import { TACTIC_IDS, pickPartner } from './tactics.js';
import { schemeModifiers } from './defense.js';
import { flowModifiers } from './flow.js';
import { mentalModifiers } from './mental.js';
import { clutchModifiers } from './clutch.js';
import { strategyModifiers } from './strategy.js';
import { personalityModifiers } from './personality.js';
import { skillModifiers } from './skills.js';
import { fatigueModifiers } from './stamina.js';

/**
 * 지금 공을 가진 선수가 할 수 있는 행동 목록.
 * @returns {{ id:string, kind:'shot'|'drive'|'pass', label:string, target?:string,
 *            points:number, prob:number, base:number, modifierTotal:number,
 *            breakdown:{label:string, value:number, kind:string}[], disabled:boolean, reason:string }[]}
 */
export function getActionOptions(match, rules) {
  const ctx = createContext(match, rules);
  const lastAction = match.actionsUsed >= rules.maxActions - 1; // 마지막 행동은 슛만
  const area = areaOf(match, rules, match.ball);
  const allowed = rules.court.actionsByArea[area];
  const options = [];

  for (const id of ['three', 'mid', 'drive', 'layup', 'dunk']) {
    const option = computeOption(id, ctx);
    if (!allowed.includes(id)) disable(option, AREA_REASONS[area][id] ?? '이 자리에서는 못 해요');
    if (id === 'dunk' && ctx.handler.stats.DUNK < ctx.table.actions.dunk.minStat) disable(option, '덩크 능력치 부족');
    if (id === 'drive' && lastAction) disable(option, '공격 시간 부족 · 슛만 가능');
    options.push(option);
  }

  for (const slot of Object.keys(ctx.team.roster)) {
    if (slot === match.ball) continue;
    const option = computeOption('pass', ctx, slot);
    if (lastAction) disable(option, '공격 시간 부족 · 슛만 가능');
    options.push(option);
  }

  // 전술 (v1.06)
  for (const id of TACTIC_IDS) {
    const option = computePlay(id, ctx);
    if (area === 'rim') disable(option, '골밑에서는 슛');
    if (lastAction) disable(option, '공격 시간 부족 · 슛만 가능');
    options.push(option);
  }
  return options;
}

// 자리 때문에 못 하는 행동의 이유
const AREA_REASONS = {
  three: { layup: '골밑(림 앞)에서만', dunk: '골밑(림 앞)에서만' },
  mid: { three: '3점 라인 안쪽이에요', layup: '골밑(림 앞)에서만', dunk: '골밑(림 앞)에서만' },
  post: { three: '골밑 옆이라 3점 불가', layup: '림 앞까지 들어가야 해요', dunk: '림 앞까지 들어가야 해요' },
  rim: { three: '골밑에서는 레이업 · 덩크', mid: '골밑에서는 레이업 · 덩크', drive: '이미 골밑' }
};

/** 계산에 필요한 것들을 한곳에 모은다 */
function createContext(match, rules) {
  const defenseSide = match.offense === 'home' ? 'away' : 'home';
  const team = match.teams[match.offense];
  const defenseTeam = match.teams[defenseSide];
  return {
    match,
    rules,
    table: rules.probability,
    team,
    defenseTeam,
    handler: team.roster[match.ball],
    defender: defenseTeam.roster[match.ball], // 같은 포지션 선수가 막는다
    rimProtector: findRimProtector(defenseTeam)
  };
}

/** 골밑 수비가 가장 좋은 선수: (INT_DEF + BLOCK) / 2 가 가장 높은 선수 */
export function findRimProtector(team) {
  let best = null;
  for (const member of Object.values(team.roster)) {
    const value = (member.stats.INT_DEF + member.stats.BLOCK) / 2;
    if (!best || value > best.value) best = { member, value };
  }
  return best;
}

function computeOption(id, ctx, target = null) {
  const { table, handler, match, rules } = ctx;
  const def = table.actions[id];
  const breakdown = [];

  // 1) 기본 확률
  const statKeys = Array.isArray(def.stat) ? def.stat : [def.stat];
  const statValue = Math.round(statKeys.reduce((sum, key) => sum + handler.stats[key], 0) / statKeys.length);
  const base = def.base + (statValue - table.statCenter) * def.perPoint;
  breakdown.push({ kind: 'base', label: `기본 ${round1(base)} (${statKeys.map(labelOf).join('+')} ${statValue})`, value: round1(base) });

  // 2) 수비 보정
  const modifiers = [];
  if (def.defense === 'RIM') {
    const rim = ctx.rimProtector;
    modifiers.push({ kind: 'defense', label: `골밑 수비 ${rim.member.player.nameKo}`, value: -(rim.value - table.statCenter) * def.defenseFactor });
  } else {
    const value = ctx.defender.stats[def.defense];
    modifiers.push({ kind: 'defense', label: `수비 ${ctx.defender.player.nameKo} ${labelOf(def.defense)} ${value}`, value: -(value - table.statCenter) * def.defenseFactor });
  }

  // 3) 포지션 보정 (카드의 주 포지션이 아닌 칸에서 뛰면 불리)
  const fit = getFit(handler.player, match.ball);
  if (table.positionFit[fit]) {
    modifiers.push({ kind: 'position', label: fit === 'sub' ? '부 포지션' : '포지션 밖', value: table.positionFit[fit] });
  }

  // 4) 수비와의 거리 (v1.06): 공 가진 선수 / 패스면 받는 선수
  const openSlot = id === 'pass' ? target : match.ball;
  const open = openInfo(match, rules, openSlot);
  const openValue = id === 'pass' ? open.pass : id === 'drive' ? open.drive : open.shot;
  if (openValue) {
    const who = id === 'pass' ? `받는 선수 ${open.label}` : open.label;
    modifiers.push({ kind: openValue > 0 ? 'open' : 'tight', label: who, value: openValue });
  }

  // 5) 상황 보정
  if ((id === 'three' || id === 'mid') && match.lastPasser) {
    modifiers.push({ kind: 'situation', label: '패스 직후 (캐치 앤 슛)', value: table.catchAndShoot });
  }
  if ((id === 'layup' || id === 'dunk') && match.lastMove === 'drive') {
    modifiers.push({ kind: 'situation', label: '돌파 성공 후 마무리', value: table.driveFinish });
  }
  if (id !== 'pass' && id !== 'drive' && match.actionsUsed >= rules.maxActions - 1) {
    modifiers.push({ kind: 'situation', label: '공격 시간 압박', value: table.lastActionPressure });
  }
  // v1.07: 상대 수비 작전 · 흐름(런) · 핫핸드 · 속공
  modifiers.push(...schemeModifiers(match, rules, id, false), ...strategyModifiers(match, rules, id, false), ...flowModifiers(match, rules, id), ...skillModifiers(match, rules, id, false), ...fatigueModifiers(match, rules, id, false), ...mentalModifiers(match, rules, id, false), ...personalityModifiers(match, rules, id, false), ...clutchModifiers(match, rules, id, false));

  // 6) 보정 합계는 ±한도 안에서
  return finishOption({ id, kind: id === 'drive' ? 'drive' : id === 'pass' ? 'pass' : 'shot', label: def.label, points: rules.points[id] ?? 0, base, breakdown, modifiers, table, target, ctx });
}

/**
 * 전술 하나의 확률 (v1.06)
 * 기본 = base + (공 가진 선수 능력치-75) x perPoint + (파트너 능력치-75) x partner.perPoint
 * 보정 = 수비 능력치, 포지션
 */
function computePlay(id, ctx) {
  const { match, rules, table, handler, team } = ctx;
  const tactic = rules.tactics[id];
  const partnerSlot = pickPartner(match, tactic);
  const partner = partnerSlot ? team.roster[partnerSlot] : null;
  const breakdown = [];

  const handlerValue = average(tactic.stat.map((key) => handler.stats[key]));
  let base = tactic.base + (handlerValue - table.statCenter) * tactic.perPoint;
  let baseLabel = `기본 ${tactic.base} · ${tactic.stat.map(labelOf).join('+')} ${Math.round(handlerValue)}`;
  if (partner) {
    const partnerValue = average(tactic.partner.stat.map((key) => partner.stats[key]));
    base += (partnerValue - table.statCenter) * tactic.partner.perPoint;
    baseLabel += ` · ${partner.player.nameKo} ${tactic.partner.stat.map(labelOf).join('+')} ${Math.round(partnerValue)}`;
  }
  breakdown.push({ kind: 'base', label: `${baseLabel} → ${round1(base)}`, value: round1(base) });

  const modifiers = [];
  const defenseSlot = tactic.defense.who === 'partner' && partnerSlot ? partnerSlot : match.ball;
  const defender = ctx.defenseTeam.roster[defenseSlot];
  const defValue = defender.stats[tactic.defense.stat];
  modifiers.push({ kind: 'defense', label: `수비 ${defender.player.nameKo} ${labelOf(tactic.defense.stat)} ${defValue}`, value: -(defValue - table.statCenter) * tactic.defense.factor });
  const fit = getFit(handler.player, match.ball);
  if (table.positionFit[fit]) modifiers.push({ kind: 'position', label: fit === 'sub' ? '부 포지션' : '포지션 밖', value: table.positionFit[fit] });
  modifiers.push(...schemeModifiers(match, rules, id, true), ...strategyModifiers(match, rules, id, true), ...flowModifiers(match, rules, id), ...skillModifiers(match, rules, id, true), ...fatigueModifiers(match, rules, id, true), ...mentalModifiers(match, rules, id, true), ...personalityModifiers(match, rules, id, true), ...clutchModifiers(match, rules, id, true));

  const option = finishOption({ id, kind: 'play', label: tactic.label, points: 0, base, breakdown, modifiers, table, target: partnerSlot ?? null, ctx });
  option.label = partner ? `${tactic.label} · ${partner.player.nameKo}` : tactic.label;
  option.playLabel = tactic.label;
  option.desc = tactic.desc;
  if (partnerSlot === undefined) disable(option, '조건에 맞는 동료가 없어요');
  return option;
}

function finishOption({ id, kind, label, points, base, breakdown, modifiers, table, target, ctx }) {
  const rawTotal = modifiers.reduce((sum, m) => sum + m.value, 0);
  const modifierTotal = Math.max(-table.modifierLimit, Math.min(table.modifierLimit, rawTotal));
  for (const m of modifiers) breakdown.push({ ...m, value: round1(m.value) });
  if (modifierTotal !== rawTotal) {
    breakdown.push({ kind: 'limit', label: `보정 한도 ±${table.modifierLimit} 적용`, value: round1(modifierTotal - rawTotal) });
  }

  const prob = Math.round(Math.max(table.min, Math.min(table.max, base + modifierTotal)));
  const option = {
    id,
    kind,
    label,
    points,
    prob,
    base: round1(base),
    modifierTotal: round1(modifierTotal),
    breakdown,
    disabled: false,
    reason: ''
  };
  if (target) {
    option.target = target;
    if (kind === 'pass') option.label = `패스 → ${ctx.team.roster[target].player.nameKo}`;
  }
  return option;
}

function average(values) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function getFit(player, slot) {
  if (player.positions.main === slot) return 'main';
  if (player.positions.sub.includes(slot)) return 'sub';
  return 'other';
}

const STAT_LABELS = { THREE: '3PT', PER_DEF: 'PER DEF', INT_DEF: 'INT DEF' };
function labelOf(key) {
  return STAT_LABELS[key] ?? key;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function disable(option, reason) {
  if (option.disabled) return;
  option.disabled = true;
  option.reason = reason;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
