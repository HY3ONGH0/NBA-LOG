// =========================================
// personality.js : 선수 성격 (v1.5, DOM 접근 없음, 순수 함수)
//
// players.json의 personality: ["iceVeins", "leader"] → data/match.json의 personality에 효과가 적혀 있다.
//   momentumGuard  : 코트에 있으면 상대 쪽으로 넘어가는 흐름이 이만큼 준다 (리더, mental.js)
//   confidenceLoss : 자신감이 떨어질 때 배수 (침착, mental.js)
//   prob           : 이 선수 행동 보정 { actions, value } (공격적)
//   trailing       : 팀이 지고 있을 때 슛 보정 (승부욕)
//   clutchBonus    : 클러치 타임 슛 · 돌파 보정 (강심장, clutch.js)
//   coldScale      : 콜드핸드 페널티 배수 (강심장 · 베테랑, flow.js)
//   fatigueScale   : 피로 페널티 배수 (베테랑, stamina.js)
// 이 파일은 다른 엔진 파일을 부르지 않는다 (여러 파일이 이 파일을 부르므로)
// =========================================

const SHOTS = ['three', 'mid', 'layup', 'dunk'];

/** 선수의 성격 목록 [{ id, label, en, desc, ...효과 }] */
export function traitsOf(member, rules) {
  return (member?.player?.personality ?? []).map((id) => (rules.personality?.[id] ? { id, ...rules.personality[id] } : null)).filter(Boolean);
}

/** 배수 효과(coldScale · fatigueScale · confidenceLoss)를 곱한 값 (없으면 1) */
export function traitScale(member, rules, key) {
  return traitsOf(member, rules).reduce((scale, trait) => (typeof trait[key] === 'number' ? scale * trait[key] : scale), 1);
}

/** 그 효과를 가진 첫 성격 (없으면 null) */
export function traitWith(member, rules, key) {
  return traitsOf(member, rules).find((trait) => trait[key] !== undefined) ?? null;
}

/** side 팀 코트 위에서 그 효과가 가장 큰 성격 { trait, member } (없으면 null) */
export function bestTeamTrait(match, rules, side, key) {
  let best = null;
  for (const member of Object.values(match.teams[side]?.roster ?? {})) {
    const trait = traitWith(member, rules, key);
    if (trait && (!best || trait[key] > best.trait[key])) best = { trait, member };
  }
  return best;
}

/**
 * 성격 보정 (probability.js가 부른다): 공격적 · 승부욕
 * @returns {{kind:'trait', label:string, value:number}[]}
 */
export function personalityModifiers(match, rules, id, isPlay = false) {
  if (!rules.personality || id === 'pass' || isPlay) return [];
  const side = match.offense;
  const member = match.teams[side].roster[match.ball];
  const modifiers = [];
  for (const trait of traitsOf(member, rules)) {
    if (trait.prob && trait.prob.actions.includes(id)) {
      modifiers.push({ kind: 'trait', label: `${trait.label} (${trait.en})`, value: trait.prob.value });
    }
    const other = side === 'home' ? 'away' : 'home';
    if (trait.trailing && SHOTS.includes(id) && match.score[side] < match.score[other]) {
      modifiers.push({ kind: 'trait', label: `${trait.label} (지고 있음)`, value: trait.trailing });
    }
  }
  return modifiers;
}
