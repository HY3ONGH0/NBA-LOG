// =========================================
// teamBuilder.js : 경기에 나갈 두 팀 만들기 (DOM 접근 없음, 순수 함수)
// =========================================
import { getGrownStats } from './growth.js';

/**
 * 내 팀: 라인업 + 성장이 반영된 카드
 * @param {object} lineup - { PG: cardId, ... }
 * @param {(cardId:string) => object} resolveCard - 성장이 반영된 카드를 돌려주는 함수
 * @param {string|null} [coachId] - 감독 (v1.7, data/coaches.json)
 */
export function buildMyTeam(lineup, resolveCard, data, rules, coachId = null) {
  const roster = {};
  for (const slot of data.config.positions) {
    const card = resolveCard(lineup[slot]);
    roster[slot] = { slot, card, player: data.playersById[card.playerId], stats: card.stats };
  }
  // 벤치 (v1.3): 라인업의 B1~B3 칸, 빈 칸은 건너뛴다
  const bench = (data.config.benchSlots ?? []).filter((key) => lineup[key]).map((key) => {
    const card = resolveCard(lineup[key]);
    return { slot: null, card, player: data.playersById[card.playerId], stats: card.stats };
  });
  // lineup: 처음 라인업 (경기가 끝난 뒤 보상 · 다시 하기에 쓴다. 교체로 roster가 바뀌어도 그대로)
  // 감독 (v1.7): 전략은 감독이 잘 쓰는 전략으로 시작 (감독이 없으면 rules.myTeam.strategy)
  const coach = coachId && data.coachesById?.[coachId] ? coachId : null;
  const strategy = (coach && data.coachesById[coach].favoredStrategy) || rules.myTeam.strategy;
  return { ...rules.myTeam, strategy, coach, side: 'home', roster, bench, lineup: { ...lineup } };
}

/**
 * 상대 팀: teams.json의 팀. 카드마다 정해진 레벨 · 돌파만큼 능력치가 오른다.
 */
export function buildOpponentTeam(teamDef, data) {
  const roster = {};
  for (const slot of data.config.positions) roster[slot] = { slot, ...grownMember(teamDef.roster[slot], data) };
  // 벤치 (v1.3)
  const bench = (teamDef.bench ?? []).map((entry) => ({ slot: null, ...grownMember(entry, data) }));
  return { teamId: teamDef.teamId, name: teamDef.name, nameKo: teamDef.nameKo, color: teamDef.color, trim: teamDef.trim, side: 'away', style: teamDef.style, strategy: teamDef.strategy ?? 'balanced', coach: teamDef.coach ?? null, difficulty: teamDef.difficulty, roster, bench };
}

/** teams.json의 카드 하나: 정해진 레벨 · 돌파만큼 능력치가 오른다 */
function grownMember(entry, data) {
  const card = data.cardsById[entry.cardId];
  const growthEntry = { level: entry.level ?? 1, exp: 0, breakthrough: entry.breakthrough ?? 0, dupes: 0, ex: false };
  const { stats } = getGrownStats(card, growthEntry, data.growth, data.statKeys);
  return { card: { ...card, stats }, player: data.playersById[card.playerId], stats, level: growthEntry.level };
}
