// =========================================
// rewards.js : 경기 보상 · 전적 · MVP 계산 (DOM 접근 없음, 순수 함수) (v1.0)
// 숫자는 모두 data/rewards.json에서 가져온다.
// =========================================
import { hashSeed } from '../core/rng.js';
import { addExp } from './growth.js';

/**
 * 새 경기의 시드. 저장 시드 + 지금까지 시작한 경기 수로 정한다.
 * (경기 도중 나갔다가 다시 시작해도 같은 주사위가 나오지 않도록 '시작한 수'를 쓴다)
 */
export function getMatchSeed(saveSeed, startedCount) {
  return hashSeed(saveSeed, 'match', startedCount);
}

/**
 * MVP 점수 = 득점 + 어시스트 · 리바운드 가중치 - 턴오버 · 놓친 슛
 * @returns {{ slot: string, score: number }}
 */
export function getMvp(box, weights) {
  let best = null;
  for (const [slot, stat] of Object.entries(box)) {
    const score = stat.pts * weights.pts
      + stat.ast * weights.ast
      + stat.reb * weights.reb
      + stat.tov * weights.tov
      + (stat.fga - stat.fgm) * weights.miss;
    if (!best || score > best.score) best = { slot, score: Math.round(score * 10) / 10 };
  }
  return best;
}

/**
 * 경기 보상 계산
 * @param {{ won:boolean, difficulty:number, firstWin:boolean, slots:string[], mvpSlot:string }} result
 * @returns {{ coin:number, shard:number, firstWin:boolean, exp: Object<string, number> }}
 */
export function computeRewards(result, rewards) {
  const key = result.won ? 'win' : 'loss';
  const difficulty = String(result.difficulty);
  const bonus = result.firstWin ? rewards.firstWinBonus : { coin: 0, shard: 0 };
  const exp = {};
  for (const slot of result.slots) {
    exp[slot] = rewards.exp[key] + (slot === result.mvpSlot ? rewards.exp.mvpBonus : 0);
  }
  return {
    coin: (rewards.coin[difficulty]?.[key] ?? 0) + bonus.coin,
    shard: (rewards.shard[difficulty]?.[key] ?? 0) + bonus.shard,
    firstWin: result.firstWin,
    exp
  };
}

/** 전적에 경기 하나를 더한 새 전적 */
export function addRecord(records, teamId, won) {
  const team = records.byTeam[teamId] ?? { wins: 0, losses: 0 };
  return {
    ...records,
    matches: records.matches + 1,
    wins: records.wins + (won ? 1 : 0),
    losses: records.losses + (won ? 0 : 1),
    byTeam: {
      ...records.byTeam,
      [teamId]: { wins: team.wins + (won ? 1 : 0), losses: team.losses + (won ? 0 : 1) }
    }
  };
}

/**
 * 카드들에 경험치를 준다.
 * @param {Object<string, object>} cards - 저장 데이터의 카드 목록 { cardId: entry }
 * @param {{ cardId:string, amount:number }[]} gains
 * @returns {{ cards: object, results: { cardId, amount, levelsGained, level, wasted }[] }}
 */
export function applyExpGains(cards, gains, growth) {
  const next = { ...cards };
  const results = [];
  for (const { cardId, amount } of gains) {
    if (!next[cardId]) continue;
    const { entry, levelsGained, wasted } = addExp(next[cardId], amount, growth);
    next[cardId] = entry;
    results.push({ cardId, amount, levelsGained, level: entry.level, wasted });
  }
  return { cards: next, results };
}
