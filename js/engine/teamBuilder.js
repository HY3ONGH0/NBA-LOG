// =========================================
// teamBuilder.js : 경기에 나갈 두 팀 만들기 (DOM 접근 없음, 순수 함수)
// =========================================
import { getGrownStats } from './growth.js';

/**
 * 내 팀: 라인업 + 성장이 반영된 카드
 * @param {object} lineup - { PG: cardId, ... }
 * @param {(cardId:string) => object} resolveCard - 성장이 반영된 카드를 돌려주는 함수
 */
export function buildMyTeam(lineup, resolveCard, data, rules) {
  const roster = {};
  for (const slot of data.config.positions) {
    const card = resolveCard(lineup[slot]);
    roster[slot] = { slot, card, player: data.playersById[card.playerId], stats: card.stats };
  }
  return { ...rules.myTeam, side: 'home', roster };
}

/**
 * 상대 팀: teams.json의 팀. 카드마다 정해진 레벨 · 돌파만큼 능력치가 오른다.
 */
export function buildOpponentTeam(teamDef, data) {
  const roster = {};
  for (const slot of data.config.positions) {
    const entry = teamDef.roster[slot];
    const card = data.cardsById[entry.cardId];
    const growthEntry = { level: entry.level ?? 1, exp: 0, breakthrough: entry.breakthrough ?? 0, dupes: 0, ex: false };
    const { stats } = getGrownStats(card, growthEntry, data.growth, data.statKeys);
    roster[slot] = { slot, card: { ...card, stats }, player: data.playersById[card.playerId], stats, level: growthEntry.level };
  }
  return { teamId: teamDef.teamId, name: teamDef.name, nameKo: teamDef.nameKo, color: teamDef.color, trim: teamDef.trim, side: 'away', style: teamDef.style, difficulty: teamDef.difficulty, roster };
}
