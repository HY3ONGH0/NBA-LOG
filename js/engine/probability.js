// =========================================
// probability.js : 행동마다 성공 확률 계산 (DOM 접근 없음, 순수 함수)
// v0.7: 임시 판정 — 공을 가진 선수의 능력치만 사용한다.
//       (수비수, 포지션, 상황 보정은 v0.8 확률 엔진에서 추가)
// 화면에 보이는 확률과 판정에 쓰는 확률은 이 함수 하나에서 나온다.
// =========================================

const ACTION_LABELS = {
  three: '3점슛',
  mid: '미드레인지',
  drive: '돌파',
  layup: '레이업',
  dunk: '덩크',
  pass: '패스'
};

/**
 * 지금 공을 가진 선수가 할 수 있는 행동 목록.
 * @param {object} match - match.js의 경기 상태
 * @param {object} rules - data/match.json
 * @returns {{ id:string, kind:'shot'|'drive'|'pass', label:string, target?:string,
 *            points:number, prob:number, breakdown:{label:string, value:number}[],
 *            disabled:boolean, reason:string }[]}
 */
export function getActionOptions(match, rules) {
  const team = match.teams[match.offense];
  const handler = team.roster[match.ball];
  const lastAction = match.actionsUsed >= rules.maxActions - 1; // 마지막 행동은 슛만
  const options = [];

  for (const id of ['three', 'mid', 'drive', 'layup', 'dunk']) {
    const option = createOption(id, handler, rules);
    if ((id === 'three' || id === 'mid') && match.inPaint) disable(option, '골밑에서는 레이업 · 덩크');
    if ((id === 'layup' || id === 'dunk') && !match.inPaint) disable(option, '돌파 성공 후 가능');
    if (id === 'dunk' && handler.stats.DUNK < rules.temporaryProbability.dunk.minStat) disable(option, '덩크 능력치 부족');
    if (id === 'drive' && match.inPaint) disable(option, '이미 골밑');
    if (id === 'drive' && lastAction) disable(option, '공격 시간 부족 · 슛만 가능');
    options.push(option);
  }

  for (const slot of Object.keys(team.roster)) {
    if (slot === match.ball) continue;
    const option = createOption('pass', handler, rules);
    option.target = slot;
    option.label = `패스 → ${team.roster[slot].player.nameKo}`;
    if (lastAction) disable(option, '공격 시간 부족 · 슛만 가능');
    options.push(option);
  }
  return options;
}

function createOption(id, handler, rules) {
  const table = rules.temporaryProbability;
  const def = table[id];
  const statValue = handler.stats[def.stat];
  const raw = def.base + (statValue - 75) * table.statFactor;
  const prob = clamp(Math.round(raw), table.min, table.max);
  return {
    id,
    kind: id === 'drive' ? 'drive' : id === 'pass' ? 'pass' : 'shot',
    label: ACTION_LABELS[id],
    points: rules.points[id] ?? 0,
    prob,
    breakdown: [{ label: `기본 ${def.base} + ${def.stat} ${statValue}`, value: prob }],
    disabled: false,
    reason: ''
  };
}

function disable(option, reason) {
  if (option.disabled) return;
  option.disabled = true;
  option.reason = reason;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
