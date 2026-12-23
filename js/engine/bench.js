// =========================================
// bench.js : 벤치 · 교체 (v1.3, DOM 접근 없음, 순수 함수)
//
// - 팀마다 벤치 최대 3명 (team.bench = [{ card, player, stats }, ...])
// - 교체는 공격이 시작될 때(아직 행동 전)만. 내 공격 · 상대 공격 모두 가능
// - 교체하면 그 칸에 벤치 선수가 들어가고, 나간 선수는 벤치에서 쉰다.
//   기록(box)도 선수를 따라간다: 코트 위 = match.box[side][slot], 벤치 = match.benchBox[side][index]
// - AI 교체: 지친 선수는 쉬던 벤치 선수와 바꾸고, 쉬던 원래 주전이 회복하면 그 칸에 다시 넣는다.
// 숫자는 data/match.json의 stamina.ai에 있다.
// =========================================
import { staminaOf } from './stamina.js';
import { findSynergies } from './synergy.js';

/** 빈 기록 한 줄 */
export function emptyLine() {
  return { pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ast: 0, reb: 0, tov: 0, stl: 0, blk: 0 };
}

/** 칸에 얼마나 맞는지 'main' | 'sub' | 'other' */
export function fitOf(player, slot) {
  if (player.positions.main === slot) return 'main';
  if (player.positions.sub.includes(slot)) return 'sub';
  return 'other';
}

/** 지금 교체할 수 있나 (공격이 시작될 때 · 행동 전 · 벤치가 있을 때) */
export function canSubstitute(match, side) {
  return !match.finished && match.actionsUsed === 0 && (match.teams[side].bench ?? []).length > 0;
}

/**
 * 교체한다 (match를 직접 바꾼다. match.js의 takeSpecial이 복사본에 부른다)
 * @returns {{ out: object, in: object }} 나간 선수 · 들어온 선수
 */
export function applySubstitution(match, rules, side, slot, benchIndex) {
  const team = match.teams[side];
  const bench = team.bench ?? [];
  const incoming = bench[benchIndex];
  const outgoing = team.roster[slot];
  if (!canSubstitute(match, side) || !incoming || !outgoing) throw new Error('교체할 수 없습니다');

  const roster = { ...team.roster, [slot]: { ...incoming, slot } };
  const nextBench = bench.map((member, index) => (index === benchIndex ? { ...outgoing, slot: null } : member));
  match.teams = { ...match.teams, [side]: { ...team, roster, bench: nextBench } };

  // 기록은 선수를 따라간다
  const benchBox = (match.benchBox?.[side] ?? bench.map(() => emptyLine())).map((line) => ({ ...line }));
  const courtLine = match.box[side][slot];
  match.box[side][slot] = benchBox[benchIndex] ?? emptyLine();
  benchBox[benchIndex] = courtLine;
  match.benchBox = { ...(match.benchBox ?? {}), [side]: benchBox };

  // 새로 들어온 선수는 연속 슛 기록이 없다 · 켜 둔 액티브 스킬은 꺼진다 · 시너지는 다시 찾는다
  if (match.streaks?.[side]?.[slot]) match.streaks = { ...match.streaks, [side]: { ...match.streaks[side], [slot]: 0 } };
  match.activeSkills = (match.activeSkills ?? []).filter((a) => !(a.side === side && a.slot === slot));
  match.synergies = { ...(match.synergies ?? {}), [side]: findSynergies(roster, rules.synergies, rules.franchises) };
  // 이 경기에서 뛴 선수 (경험치 · 기록용)
  const played = new Set(match.played?.[side] ?? Object.values(team.roster).map((m) => m.card.cardId));
  played.add(incoming.card.cardId);
  match.played = { ...(match.played ?? {}), [side]: [...played] };
  return { out: outgoing, in: incoming };
}

/** 선수의 대략적인 실력 (AI가 벤치에서 누구를 넣을지 고를 때) */
function ratingOf(member) {
  const values = Object.values(member.stats);
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * AI가 할 교체 목록 (공격이 시작될 때)
 * 1) 체력이 subOutBelow 아래인 선수 → 그 칸에 맞는(주 · 부 포지션) 벤치 선수 중 체력 subInAbove 이상, 가장 좋은 선수
 * 2) 그 칸의 원래 주전이 벤치에서 subInAbove 이상 회복했고, 지금 선수보다 returnGap 이상 생생하면 → 다시 넣는다
 * @returns {{ id:'sub', side:string, target:string, bench:number }[]}
 */
export function chooseAiSubs(match, rules, side) {
  const policy = rules.stamina?.ai;
  if (!policy || !canSubstitute(match, side)) return [];
  const team = match.teams[side];
  const used = new Set();
  const choices = [];
  const fits = (member, slot) => fitOf(member.player, slot) !== 'other';
  const restedBench = (slot) => team.bench
    .map((member, index) => ({ member, index }))
    .filter(({ member, index }) => !used.has(index) && fits(member, slot) && staminaOf(match, rules, side, member) >= policy.subInAbove)
    .sort((a, b) => ratingOf(b.member) - ratingOf(a.member));

  for (const slot of Object.keys(team.roster)) {
    if (choices.length >= policy.maxPerTurn) break;
    const current = team.roster[slot];
    const rested = restedBench(slot);
    const starterId = match.starters?.[side]?.[slot];
    const now = staminaOf(match, rules, side, current);
    // 쉬던 주전은 지금 선수보다 확실히 회복했을 때만 돌아온다 (방금 한 교체를 바로 되돌리지 않게)
    const starter = current.card.cardId === starterId ? null
      : rested.find(({ member }) => member.card.cardId === starterId && staminaOf(match, rules, side, member) - now >= (policy.returnGap ?? 0));
    const tired = now < policy.subOutBelow;
    const pick = starter ?? (tired ? rested[0] : null);
    if (pick) {
      used.add(pick.index);
      choices.push({ id: 'sub', side, target: slot, bench: pick.index });
    }
  }
  return choices;
}

/**
 * 이 경기에서 뛴 선수와 기록 (경기 결과 · MVP · 경험치용)
 * 코트 위 선수는 칸 이름(PG ...), 벤치에서 들어갔다 나온 선수는 'B1' ~ 'B3'
 * (벤치에 앉아만 있던 선수는 빠진다)
 * @returns {{ key:string, member:object, line:object, bench:boolean }[]}
 */
export function playedLines(match, side) {
  const team = match.teams[side];
  const lines = Object.entries(team.roster).map(([slot, member]) => ({ key: slot, member, line: match.box[side][slot], bench: false }));
  const played = new Set(match.played?.[side] ?? []);
  (team.bench ?? []).forEach((member, index) => {
    if (played.has(member.card.cardId)) lines.push({ key: `B${index + 1}`, member, line: match.benchBox?.[side]?.[index] ?? emptyLine(), bench: true });
  });
  return lines;
}
