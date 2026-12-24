// =========================================
// coach.js : 감독 (v1.7, DOM 접근 없음, 순수 함수)
//
// 팀마다 감독이 한 명 있다 (team.coach = coachId, data/coaches.json)
// - effects: 스킬과 같은 모양의 효과. skills.js 해석기가 그대로 처리한다 (칩 아이콘 ◈)
//     positions가 있으면 그 칸(PG~C)에 선 선수에게만, 없으면 팀 전체
//     팀 하나에 한 번만 걸려야 하는 효과(defense · rebound · stop)는 첫 칸 선수에게만 붙인다
// - favoredStrategy · strategyBoost: 감독이 잘 쓰는 전략이면 그 전략의 좋은 효과 x배 (경기도 그 전략으로 시작)
// - synergyScale(시너지 효과 · 상한 x배) · confidenceGain(자신감이 오를 때 x배)
//   drainScale(체력 소모 x배) · fastBreakChance(속공 확률 +%)
// =========================================

const PER_PLAYER = ['prob', 'tightResist', 'assist', 'block', 'blockResist', 'andOne', 'freeThrow'];

/** 감독 정의 (없으면 null) */
export function coachById(rules, coachId) {
  return (coachId && rules.coaches?.[coachId]) || null;
}

/** side 팀의 감독 (없으면 null) */
export function coachOf(match, rules, side) {
  return coachById(rules, match.teams?.[side]?.coach);
}

/** 감독 수치 (감독이 없거나 값이 없으면 fallback) */
export function coachValue(match, rules, side, key, fallback) {
  return coachOf(match, rules, side)?.[key] ?? fallback;
}

/**
 * slot 선수에게 걸리는 감독 효과 (skills.js liveEffects가 부른다)
 * @returns {{ coach:object, effect:object }[]}
 */
export function coachEffectsFor(match, rules, side, slot, type) {
  const coach = coachOf(match, rules, side);
  if (!coach) return [];
  const anchor = Object.keys(match.teams[side].roster)[0];
  const found = [];
  for (const effect of coach.effects ?? []) {
    if (effect.type !== type) continue;
    if (effect.positions) {
      if (!effect.positions.includes(slot)) continue;
    } else if (!PER_PLAYER.includes(type) && slot !== anchor) continue;
    found.push({ coach, effect });
  }
  return found;
}

/** 감독이 잘 쓰는 전략이면 배수, 아니면 1 */
export function strategyBoostOf(match, rules, side, strategyId) {
  const coach = coachOf(match, rules, side);
  return coach && coach.favoredStrategy === strategyId ? coach.strategyBoost ?? 1 : 1;
}

/** 시너지 상한에 감독 배수를 곱한다 (공격 팀 · 수비 팀 각각) */
export function coachSynergyCap(match, rules, cap) {
  if (!cap) return cap;
  const defense = match.offense === 'home' ? 'away' : 'home';
  return {
    ...cap,
    offense: cap.offense == null ? cap.offense : cap.offense * coachValue(match, rules, match.offense, 'synergyScale', 1),
    defense: cap.defense == null ? cap.defense : cap.defense * coachValue(match, rules, defense, 'synergyScale', 1)
  };
}

/** 감독 효과를 사람이 읽을 줄로 (화면용) */
export function describeCoach(coach, rules) {
  const lines = [];
  const strategy = coach.favoredStrategy && rules.strategies?.list[coach.favoredStrategy];
  if (strategy) lines.push(`주 전략: ${strategy.label} (좋은 효과 x${coach.strategyBoost ?? 1}, 경기 시작 전략)`);
  if (coach.synergyScale) lines.push(`시너지 효과 · 상한 x${coach.synergyScale}`);
  if (coach.confidenceGain) lines.push(`자신감 오름 x${coach.confidenceGain}`);
  if (coach.drainScale) lines.push(`체력 소모 x${coach.drainScale}`);
  if (coach.fastBreakChance) lines.push(`속공 확률 +${coach.fastBreakChance}%`);
  const ACTION = { pass: '패스', three: '3점', mid: '미드', layup: '레이업', dunk: '덩크', drive: '돌파', shot: '슛' };
  const TYPE = { prob: '', defense: '상대 ', rebound: '리바운드 ', block: '블록 ' };
  for (const effect of coach.effects ?? []) {
    const who = effect.positions ? `${effect.positions.join(' · ')} ` : '';
    const what = (effect.actions ?? []).map((a) => ACTION[a] ?? a).join(' · ');
    const sign = effect.value > 0 ? '+' : '';
    lines.push(`${who}${TYPE[effect.type] ?? ''}${what}${effect.note ? ` (${effect.note})` : ''} ${sign}${effect.value}%`.replace(/\s+/g, ' ').trim());
  }
  return lines;
}
