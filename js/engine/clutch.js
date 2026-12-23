// =========================================
// clutch.js : 클러치 (v1.5, DOM 접근 없음, 순수 함수)
//
// - 클러치 타임: 4쿼터 막판 접전(flow.js isClutch), 연장전은 항상
// - 선수마다 clutch 수치 0~100 (players.json). 클러치 타임에 공을 잡으면
//   (clutch - center) × factor 만큼 슛 · 돌파가 바뀐다. 높은 선수는 강해지고 낮은 선수는 흔들린다.
// - 클러치 타임엔 피로 페널티를 일부 무시한다: × (1 - clutch / 200), 최대 절반까지만 (완전히 없애지 않는다)
// - 강심장(Ice Veins) 성격은 클러치 타임에 더 강하다 (personality.js)
// 숫자는 data/match.json의 clutch에 있다.
// =========================================
import { isClutch } from './flow.js';
import { traitWith } from './personality.js';

/** 선수의 clutch 수치 (없으면 기준값) */
export function clutchRatingOf(member, rules) {
  return member?.player?.clutch ?? rules.clutch?.center ?? 75;
}

/**
 * 클러치 보정 (probability.js가 부른다). 클러치 타임의 슛 · 돌파 · 전술(일부)
 * @returns {{kind:'clutch'|'trait', label:string, value:number}[]}
 */
export function clutchModifiers(match, rules, id, isPlay = false) {
  const c = rules.clutch;
  if (!c || id === 'pass' || !isClutch(match, rules)) return [];
  const member = match.teams[match.offense].roster[match.ball];
  const rating = clutchRatingOf(member, rules);
  const share = isPlay ? c.playShare : 1;
  const modifiers = [];
  const value = round1((rating - c.center) * c.factor * share);
  if (value) modifiers.push({ kind: 'clutch', label: `클러치 ${rating}`, value });
  const ice = traitWith(member, rules, 'clutchBonus');
  if (ice) modifiers.push({ kind: 'trait', label: `${ice.label} (${ice.en})`, value: round1(ice.clutchBonus * share) });
  return modifiers;
}

/** 클러치 타임 피로 경감 비율 (0 ~ maxRelief). 클러치가 아니면 0 */
export function clutchFatigueRelief(match, rules, member) {
  const c = rules.clutch;
  if (!c || !isClutch(match, rules)) return 0;
  return Math.min(c.maxRelief, clutchRatingOf(member, rules) / c.fatigueReliefDivisor);
}

function round1(value) {
  return Math.round(value * 10) / 10;
}
