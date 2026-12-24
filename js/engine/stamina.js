// =========================================
// stamina.js : 체력 (v1.3, DOM 접근 없음, 순수 함수)
//
// - 선수마다 체력 0~100 (시작 100). match.stamina = { home: { cardId: 82.4 }, away: { ... } }
//   (칸이 아니라 카드로 기억한다: 교체해도 체력은 선수를 따라간다)
// - 코트 위 선수는 공격 한 번마다(공격 · 수비 모두) 조금씩, 공을 가진 선수는 행동할 때 더 지친다.
// - 벤치 선수는 공격 한 번마다 회복, 쿼터가 끝나면 모두 회복(하프타임은 더), 작전 타임이면 그 팀 코트 위 선수 회복
// - 체력 구간(정상 · 경미한 피로 · 피로 · 심한 피로 · 탈진)에 따라 슛 · 돌파 · 전술 확률이 내려가고,
//   지친 수비수를 상대하면 공격이 쉬워진다.
// - 선수 STAMINA 능력치가 높을수록 덜 지치고 피로 보정도 작다.
// 숫자는 data/match.json의 stamina에 있다. 이름이 drain / recover / apply로 시작하는 함수는 match를 직접 바꾼다.
// =========================================
import { drainScaleOf } from './strategy.js';
import { liveEffects, skillScaleOf } from './skills.js';
import { clutchFatigueRelief } from './clutch.js';
import { traitScale } from './personality.js';

const SHOTS = ['three', 'mid', 'layup', 'dunk'];

/** 선수(코트 위 · 벤치)의 지금 체력 */
export function staminaOf(match, rules, side, member) {
  if (!member) return rules.stamina?.start ?? 100;
  return match.stamina?.[side]?.[member.card.cardId] ?? rules.stamina?.start ?? 100;
}

/** 체력 구간 { min, label, penalty, tone } */
export function tierOf(rules, value) {
  const tiers = rules.stamina?.tiers ?? [];
  return tiers.find((tier) => value >= tier.min) ?? tiers[tiers.length - 1] ?? { label: '정상', penalty: 0, tone: 'fresh' };
}

/** STAMINA 능력치에 따른 배수: 높으면 1보다 작다 (덜 지치고, 피로 보정도 작다) */
function statScale(member, rules, factor) {
  const s = rules.stamina;
  return clamp(1 - (member.stats.STAMINA - s.statCenter) * factor, s.scaleMin, s.scaleMax);
}

/** 경기 시작 체력 (두 팀 코트 위 · 벤치 모두) */
export function createStamina(teams, rules) {
  const start = rules.stamina?.start ?? 100;
  const result = {};
  for (const side of ['home', 'away']) {
    result[side] = {};
    for (const member of [...Object.values(teams[side].roster), ...(teams[side].bench ?? [])]) result[side][member.card.cardId] = start;
  }
  return result;
}

/** 한 선수의 체력을 바꾼다 (0~100) */
function change(match, side, member, amount) {
  const sideStamina = { ...(match.stamina?.[side] ?? {}) };
  const now = sideStamina[member.card.cardId] ?? 100;
  sideStamina[member.card.cardId] = Math.round(clamp(now + amount, 0, 100) * 10) / 10;
  match.stamina = { ...(match.stamina ?? {}), [side]: sideStamina };
}

/** 공 가진 선수가 행동하면 더 지친다 (actionId: three, pass, drive, pickAndRoll ...) */
export function drainAction(match, rules, side, slot, actionId, isPlay = false) {
  const s = rules.stamina;
  if (!s) return;
  const member = match.teams[side].roster[slot];
  const cost = isPlay ? s.actionCost.play : s.actionCost[actionId] ?? 0;
  if (cost) change(match, side, member, -cost * statScale(member, rules, s.drainFactor));
}

/** 공격 한 번이 끝날 때: 코트 위는 지치고, 벤치는 쉰다 */
export function drainPossession(match, rules) {
  const s = rules.stamina;
  if (!s) return;
  for (const side of ['home', 'away']) {
    const team = match.teams[side];
    const scale = drainScaleOf(match, rules, side); // 런앤건은 더 지친다 (v1.6)
    for (const member of Object.values(team.roster)) change(match, side, member, -s.drainPerPossession * scale * statScale(member, rules, s.drainFactor));
    for (const member of team.bench ?? []) change(match, side, member, s.benchRecoverPerPossession);
  }
}

/** 쿼터 끝 (하프타임이면 더) */
export function recoverPeriod(match, rules, halftime) {
  const s = rules.stamina;
  if (!s) return;
  const amount = halftime ? s.halftimeRecover : s.periodRecover;
  for (const side of ['home', 'away']) {
    const team = match.teams[side];
    for (const member of [...Object.values(team.roster), ...(team.bench ?? [])]) change(match, side, member, amount);
  }
}

/** 작전 타임: 그 팀 코트 위 선수가 숨을 돌린다 */
export function recoverTimeout(match, rules, side) {
  const s = rules.stamina;
  if (!s) return;
  for (const member of Object.values(match.teams[side].roster)) change(match, side, member, s.timeoutRecover);
}

/**
 * 한 선수의 피로 보정 (음수, 0이면 없음)
 * 구간 보정 x STAMINA 배수 x (1 - 스킬 버팀, 예: Mamba Mentality)
 */
export function fatiguePenalty(match, rules, side, slot) {
  const s = rules.stamina;
  if (!s) return { value: 0, tier: null, value100: 100 };
  const member = match.teams[side].roster[slot];
  const value100 = staminaOf(match, rules, side, member);
  const tier = tierOf(rules, value100);
  if (!tier.penalty) return { value: 0, tier, value100 };
  let resist = 0;
  let resistSkill = null;
  if (rules.skills) {
    for (const { skill, effect, scale } of liveEffects(match, rules, side, slot, 'fatigueResist')) {
      const share = Math.min(1, effect.value * scale);
      if (share > resist) {
        resist = share;
        resistSkill = skill.name;
      }
    }
  }
  // v1.5: 베테랑은 피로 영향이 줄고, 클러치 타임엔 clutch 수치만큼 일부 무시한다 (최대 절반)
  const relief = clutchFatigueRelief(match, rules, member);
  const scale = traitScale(member, rules, 'fatigueScale');
  const value = Math.round(tier.penalty * statScale(member, rules, s.penaltyFactor) * (1 - resist) * scale * (1 - relief) * 10) / 10;
  return { value, tier, value100, resistSkill, relief };
}

/**
 * 체력 보정 (probability.js가 부른다)
 * - 공 가진 선수가 지쳤으면 슛 · 돌파 · 전술(일부)이 내려간다 (패스는 그대로)
 * - 막는 수비수가 지쳤으면 그만큼(일부) 쉬워진다
 */
export function fatigueModifiers(match, rules, id, isPlay = false) {
  const s = rules.stamina;
  if (!s || id === 'pass') return [];
  const modifiers = [];
  const side = match.offense;
  const defSide = side === 'home' ? 'away' : 'home';
  const share = isPlay ? s.playShare : 1;
  const mine = fatiguePenalty(match, rules, side, match.ball);
  if (mine.value) {
    const resist = (mine.resistSkill ? ` · ✦ ${mine.resistSkill}` : '') + (mine.relief ? ` · 클러치 -${Math.round(mine.relief * 100)}%` : '');
    modifiers.push({ kind: 'fatigue', label: `체력 ${Math.round(mine.value100)} ${mine.tier.label}${resist}`, value: round1(mine.value * share) });
  }
  const defenderSlot = SHOTS.includes(id) && (id === 'layup' || id === 'dunk') ? rimProtectorSlot(match.teams[defSide]) : match.ball;
  const theirs = fatiguePenalty(match, rules, defSide, defenderSlot);
  if (theirs.value) {
    const name = match.teams[defSide].roster[defenderSlot].player.nameKo;
    modifiers.push({ kind: 'fatigue', label: `수비 ${name} ${theirs.tier.label}`, value: round1(-theirs.value * s.defenseShare * share) });
  }
  return modifiers;
}

/** 골밑 수비 선수 (probability.js findRimProtector와 같은 기준: INT_DEF + BLOCK) */
function rimProtectorSlot(team) {
  let best = null;
  for (const [slot, member] of Object.entries(team.roster)) {
    const value = member.stats.INT_DEF + member.stats.BLOCK;
    if (!best || value > best.value) best = { slot, value };
  }
  return best.slot;
}

/** 스킬 버팀(fatigueResist) 세기를 화면에 보여 줄 때 (카드 상세) */
export function fatigueResistOf(member, rules) {
  const effect = (member?.card?.skills ?? []).map((id) => rules.skills?.[id]).filter(Boolean)
    .flatMap((skill) => skill.effects ?? []).find((e) => e.type === 'fatigueResist');
  return effect ? Math.min(1, effect.value * skillScaleOf(member, rules)) : 0;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
