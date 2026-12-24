// =========================================
// state.js : 지금 게임 상태. 바뀔 때마다 localStorage에 저장한다. (v0.5~)
// =========================================
import { loadSave, writeSave, resetSave, createCardEntry, setActiveSaveKey } from './save.js';
import { saveKeyFor, logOut as forgetLogin } from './accounts.js';
import { rollPack, applyPackCards, canBuyPack } from '../engine/packs.js';
import {
  addExp, canTrain, canBreakthrough, applyBreakthrough, getBreakthroughCost, canAwaken,
  getGrownStats, getEvolutionStage, getLevelCap, getExpToNext, isPotentialOpen, getPotentialStats
} from '../engine/growth.js';
import { createMatch } from '../engine/match.js';
import { playedLines } from '../engine/bench.js';
import { getMatchSeed, getMvp, computeRewards, addRecord, applyExpGains } from '../engine/rewards.js';

const state = {
  data: null,            // dataLoader가 불러온 데이터
  profile: null,         // 로그인한 계정 { id, nickname } (v1.05)
  save: null,            // 저장 데이터 (collection, lineup, ...)
  confirmedLineup: null, // 확정 버튼을 누른 라인업 (저장하지 않음)
  notice: null,          // 시작할 때 알려 줄 문장 (저장 데이터 문제 등)
  match: null,           // 진행 중인 경기 (v0.7~, 저장하지 않음)
  matchOpponent: null,   // 고른 상대 팀 id
  matchPractice: false,  // 같은 시드로 다시 하는 연습 경기 (보상 없음, v1.0)
  matchReward: null,     // 끝난 경기의 보상 결과 (두 번 받지 않도록, v1.0)
  /** 지금 라인업 { PG: cardId|null, ... } */
  get lineup() {
    return this.save.lineup;
  }
};

export function getState() {
  return state;
}

/** 게임 데이터를 넣는다. (저장 데이터는 로그인한 뒤에 불러온다) */
export function initState(data) {
  state.data = data;
}

/** 로그인한 계정의 저장 데이터를 불러온다. (v1.05) */
export function enterProfile(profile) {
  setActiveSaveKey(saveKeyFor(profile.id));
  const { save, notice } = loadSave(state.data.config, state.data);
  state.profile = { id: profile.id, nickname: profile.nickname };
  state.save = save;
  state.notice = notice;
  state.confirmedLineup = null;
  setMatch(null);
}

/** 로그아웃: 지금 상태를 비운다 (저장 데이터는 계정에 그대로 남는다) */
export function leaveProfile() {
  forgetLogin();
  state.profile = null;
  state.save = null;
  state.confirmedLineup = null;
  setMatch(null);
}

/** 시작 알림을 한 번만 꺼내 간다. */
export function takeNotice() {
  const notice = state.notice;
  state.notice = null;
  return notice;
}

function commit(nextSave) {
  state.save = nextSave;
  writeSave(nextSave);
}

// ---------- 컬렉션 ----------
export function isOwned(cardId) {
  return Boolean(state.save.collection.cards[cardId]);
}

/** 가지고 있는 카드 (성장이 반영된 카드) */
export function getOwnedCards() {
  return state.data.cards.filter((card) => isOwned(card.cardId)).map((card) => getEffectiveCard(card.cardId));
}

/**
 * 성장이 반영된 카드. (v0.65)
 * 보유한 카드면 stats에 레벨 · 돌파 · 잠재력 · EX 보너스를 더하고 growth 정보를 붙인다.
 * 보유하지 않은 카드는 원래 카드 그대로 (growth: null).
 */
export function getEffectiveCard(cardId) {
  const { data } = state;
  const card = data.cardsById[cardId];
  const entry = state.save?.collection.cards[cardId];
  if (!entry) return { ...card, growth: null };
  const { stats, bonus } = getGrownStats(card, entry, data.growth, data.statKeys);
  return {
    ...card,
    stats,
    baseStats: card.stats,
    growth: {
      ...entry,
      bonus,
      levelCap: getLevelCap(entry, data.growth),
      expToNext: getExpToNext(entry.level, data.growth),
      stage: getEvolutionStage(entry, data.growth),
      potentialOpen: isPotentialOpen(entry, data.growth),
      potentialStats: getPotentialStats(card, data.growth, data.statKeys)
    }
  };
}

// ---------- 라인업 ----------
/** 한 칸에 카드를 넣는다. cardId가 null이면 칸을 비운다. */
export function setLineupSlot(position, cardId) {
  commit({ ...state.save, lineup: { ...state.save.lineup, [position]: cardId } });
  state.confirmedLineup = null; // 바꾸면 다시 확정해야 한다
}

/** 감독을 바꾼다 (v1.7) */
export function setCoach(coachId) {
  commit({ ...state.save, coach: coachId });
}

export function confirmLineup() {
  state.confirmedLineup = { ...state.save.lineup };
}

// ---------- 팩 ----------
/**
 * 팩을 사서 연다. 코인을 빼고 카드를 넣은 뒤 바로 저장한다.
 * (개봉 연출 중에 새로고침해도 카드는 사라지지 않는다)
 * @returns {{ ok:boolean, reason:string, results?: object[] }}
 */
export function buyPack(packId) {
  const pack = state.data.packs.find((p) => p.packId === packId);
  const { collection } = state.save;
  const check = canBuyPack(pack, collection.coin);
  if (!check.ok) return check;

  const cardIds = rollPack(pack, state.data.cards, state.save.seed, collection.packsOpened);
  const applied = applyPackCards(collection, cardIds, state.data, createCardEntry);
  commit({
    ...state.save,
    collection: {
      ...applied.collection,
      coin: collection.coin - pack.price,
      packsOpened: collection.packsOpened + 1
    }
  });
  return { ok: true, reason: '', results: applied.results };
}

// ---------- 카드 성장 (v0.65) ----------
function updateCard(cardId, entry, shardSpent) {
  const { collection } = state.save;
  commit({
    ...state.save,
    collection: {
      ...collection,
      shard: collection.shard - shardSpent,
      cards: { ...collection.cards, [cardId]: entry }
    }
  });
}

/** 훈련: Shard를 써서 경험치를 얻는다. */
export function trainCard(cardId) {
  const { growth } = state.data;
  const entry = state.save.collection.cards[cardId];
  const check = canTrain(entry, state.save.collection.shard, growth);
  if (!check.ok) return check;
  const result = addExp(entry, growth.training.exp, growth);
  updateCard(cardId, result.entry, growth.training.shardCost);
  return { ok: true, reason: '', levelsGained: result.levelsGained };
}

/** 한계 돌파: 중복 카드 + Shard를 써서 레벨 상한을 올린다. */
export function breakthroughCard(cardId) {
  const { growth } = state.data;
  const entry = state.save.collection.cards[cardId];
  const check = canBreakthrough(entry, state.save.collection.shard, growth);
  if (!check.ok) return check;
  const cost = getBreakthroughCost(entry, growth);
  updateCard(cardId, applyBreakthrough(entry, growth), cost.shard);
  return { ok: true, reason: '' };
}

/** EX 각성: 최대까지 키운 카드를 EX로 만든다. */
export function awakenCard(cardId) {
  const { growth } = state.data;
  const entry = state.save.collection.cards[cardId];
  const check = canAwaken(entry, state.save.collection.shard, growth);
  if (!check.ok) return check;
  updateCard(cardId, { ...entry, ex: true }, growth.ex.shardCost);
  return { ok: true, reason: '' };
}

// ---------- 설정 ----------
/** 개발 · 테스트용 코인 (게임 안 재화일 뿐, 실제 돈과 관계없음) */
export function addDevCoin() {
  const amount = state.data.config.economy.devCoinAmount;
  const { collection } = state.save;
  commit({ ...state.save, collection: { ...collection, coin: collection.coin + amount } });
  return amount;
}

/** 개발 · 테스트용 Shard (카드 성장 시험용) */
export function addDevShard() {
  const amount = state.data.config.economy.devShardAmount;
  const { collection } = state.save;
  commit({ ...state.save, collection: { ...collection, shard: collection.shard + amount } });
  return amount;
}

/** 설정 하나를 바꾸고 저장한다. 예: setSetting('animSpeed', 'fast') (v1.05) */
export function setSetting(key, value) {
  commit({ ...state.save, settings: { ...state.save.settings, [key]: value } });
}

export function resetAllData() {
  state.save = resetSave(state.data.config);
  state.confirmedLineup = null;
}

// ---------- 경기 (v0.7) ----------
export function setMatch(match, opponentId = state.matchOpponent) {
  state.match = match;
  state.matchOpponent = opponentId;
  if (!match) {
    state.matchPractice = false;
    state.matchReward = null;
  }
}

/**
 * 정식 경기를 시작한다. (v1.0)
 * 시드는 저장 시드 + 시작한 경기 수로 정하고, 시작하자마자 시작 수를 저장한다.
 */
export function startMatch(home, away, opponentId) {
  const { records } = state.save;
  const seed = getMatchSeed(state.save.seed, records.started);
  commit({ ...state.save, records: { ...records, started: records.started + 1 } });
  setMatch(createMatch({ home, away }, state.data.match, seed), opponentId);
  state.matchPractice = false;
  state.matchReward = null;
}

/** 같은 시드로 다시: 연습 경기라 전적 · 보상이 없다. (v0.8, v1.0) */
export function startPracticeMatch(teams, seed) {
  setMatch(createMatch(teams, state.data.match, seed));
  state.matchPractice = true;
  state.matchReward = null;
}

/**
 * 끝난 경기를 정리한다: 전적 · Coin · Shard · 카드 경험치. (v1.0)
 * 여러 번 불러도 한 번만 받는다.
 * @returns {{ practice:boolean, won:boolean, mvp:object, coin?, shard?, firstWin?, exp? }}
 */
export function finishMatch() {
  const { match, data } = state;
  if (!match?.finished) return null;
  if (state.matchReward) return state.matchReward;

  const won = match.score.home > match.score.away;
  // 뛴 선수 모두 (교체로 들어간 벤치 선수 포함, v1.3)
  const lines = playedLines(match, 'home');
  const mvp = getMvp(Object.fromEntries(lines.map((l) => [l.key, l.line])), data.rewards.mvpWeights);
  if (state.matchPractice) {
    state.matchReward = { practice: true, won, mvp };
    return state.matchReward;
  }

  const teamId = state.matchOpponent;
  const records = state.save.records;
  const firstWin = won && !(records.byTeam[teamId]?.wins > 0);
  const slots = lines.map((l) => l.key);
  const reward = computeRewards({ won, difficulty: match.teams.away.difficulty, firstWin, slots, mvpSlot: mvp.slot }, data.rewards);
  const gains = lines.map((l) => ({ slot: l.key, cardId: l.member.card.cardId, amount: reward.exp[l.key] }));
  const { collection } = state.save;
  const applied = applyExpGains(collection.cards, gains, data.growth);

  commit({
    ...state.save,
    records: addRecord(records, teamId, won),
    collection: {
      ...collection,
      cards: applied.cards,
      coin: collection.coin + reward.coin,
      shard: collection.shard + reward.shard
    }
  });
  state.matchReward = {
    practice: false,
    won,
    mvp,
    coin: reward.coin,
    shard: reward.shard,
    firstWin,
    exp: applied.results.map((result) => ({ ...result, slot: gains.find((g) => g.cardId === result.cardId).slot }))
  };
  return state.matchReward;
}
