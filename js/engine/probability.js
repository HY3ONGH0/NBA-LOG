// =========================================
// probability.js : 확률 엔진 (v0.8, DOM 접근 없음, 순수 함수)
//
// 확률 = 기본 확률 + 보정 합계
//   기본 확률 = base + (내 능력치 - 75) x perPoint
//   보정: 수비수, 포지션, 패스 직후(캐치 앤 슛), 돌파 성공 후 마무리, 공격 시간 압박
//   보정 합계는 ±25를 넘지 않고, 최종 확률은 5% ~ 95%
// 화면에 보이는 확률(breakdown 포함)과 판정에 쓰는 확률은 모두 이 파일 하나에서 나온다.
// 숫자는 모두 data/match.json의 probability에 있다.
// =========================================

/**
 * 지금 공을 가진 선수가 할 수 있는 행동 목록.
 * @returns {{ id:string, kind:'shot'|'drive'|'pass', label:string, target?:string,
 *            points:number, prob:number, base:number, modifierTotal:number,
 *            breakdown:{label:string, value:number, kind:string}[], disabled:boolean, reason:string }[]}
 */
export function getActionOptions(match, rules) {
  const ctx = createContext(match, rules);
  const lastAction = match.actionsUsed >= rules.maxActions - 1; // 마지막 행동은 슛만
  const options = [];

  for (const id of ['three', 'mid', 'drive', 'layup', 'dunk']) {
    const option = computeOption(id, ctx);
    if ((id === 'three' || id === 'mid') && match.inPaint) disable(option, '골밑에서는 레이업 · 덩크');
    if ((id === 'layup' || id === 'dunk') && !match.inPaint) disable(option, '돌파 성공 후 가능');
    if (id === 'dunk' && ctx.handler.stats.DUNK < ctx.table.actions.dunk.minStat) disable(option, '덩크 능력치 부족');
    if (id === 'drive' && match.inPaint) disable(option, '이미 골밑');
    if (id === 'drive' && lastAction) disable(option, '공격 시간 부족 · 슛만 가능');
    options.push(option);
  }

  for (const slot of Object.keys(ctx.team.roster)) {
    if (slot === match.ball) continue;
    const option = computeOption('pass', ctx, slot);
    if (lastAction) disable(option, '공격 시간 부족 · 슛만 가능');
    options.push(option);
  }
  return options;
}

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

  // 4) 상황 보정
  if ((id === 'three' || id === 'mid') && match.lastPasser) {
    modifiers.push({ kind: 'situation', label: '패스 직후 (캐치 앤 슛)', value: table.catchAndShoot });
  }
  if ((id === 'layup' || id === 'dunk') && match.inPaint && match.offensiveRebounds === 0) {
    modifiers.push({ kind: 'situation', label: '돌파 성공 후 마무리', value: table.driveFinish });
  }
  if (id !== 'pass' && id !== 'drive' && match.actionsUsed >= rules.maxActions - 1) {
    modifiers.push({ kind: 'situation', label: '공격 시간 압박', value: table.lastActionPressure });
  }

  // 5) 보정 합계는 ±한도 안에서
  const rawTotal = modifiers.reduce((sum, m) => sum + m.value, 0);
  const modifierTotal = Math.max(-table.modifierLimit, Math.min(table.modifierLimit, rawTotal));
  for (const m of modifiers) breakdown.push({ ...m, value: round1(m.value) });
  if (modifierTotal !== rawTotal) {
    breakdown.push({ kind: 'limit', label: `보정 한도 ±${table.modifierLimit} 적용`, value: round1(modifierTotal - rawTotal) });
  }

  const prob = Math.round(Math.max(table.min, Math.min(table.max, base + modifierTotal)));
  const option = {
    id,
    kind: id === 'drive' ? 'drive' : id === 'pass' ? 'pass' : 'shot',
    label: def.label,
    points: rules.points[id] ?? 0,
    prob,
    base: round1(base),
    modifierTotal: round1(modifierTotal),
    breakdown,
    disabled: false,
    reason: ''
  };
  if (target) {
    option.target = target;
    option.label = `패스 → ${ctx.team.roster[target].player.nameKo}`;
  }
  return option;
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
