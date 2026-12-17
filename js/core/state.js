// =========================================
// state.js : 지금 게임 상태. 바뀔 때마다 localStorage에 저장한다. (v0.5~)
// =========================================
import { loadSave, writeSave, resetSave, createCardEntry } from './save.js';
import { rollPack, applyPackCards, canBuyPack } from '../engine/packs.js';

const state = {
  data: null,            // dataLoader가 불러온 데이터
  save: null,            // 저장 데이터 (collection, lineup, ...)
  confirmedLineup: null, // 확정 버튼을 누른 라인업 (저장하지 않음)
  notice: null,          // 시작할 때 알려 줄 문장 (저장 데이터 문제 등)
  /** 지금 라인업 { PG: cardId|null, ... } */
  get lineup() {
    return this.save.lineup;
  }
};

export function getState() {
  return state;
}

/** 데이터를 넣고 저장 데이터를 불러온다. */
export function initState(data) {
  state.data = data;
  const { save, notice } = loadSave(data.config, data);
  state.save = save;
  state.notice = notice;
  state.confirmedLineup = null;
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

export function getOwnedCards() {
  return state.data.cards.filter((card) => isOwned(card.cardId));
}

// ---------- 라인업 ----------
/** 한 칸에 카드를 넣는다. cardId가 null이면 칸을 비운다. */
export function setLineupSlot(position, cardId) {
  commit({ ...state.save, lineup: { ...state.save.lineup, [position]: cardId } });
  state.confirmedLineup = null; // 바꾸면 다시 확정해야 한다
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

// ---------- 설정 ----------
/** 개발 · 테스트용 코인 (게임 안 재화일 뿐, 실제 돈과 관계없음) */
export function addDevCoin() {
  const amount = state.data.config.economy.devCoinAmount;
  const { collection } = state.save;
  commit({ ...state.save, collection: { ...collection, coin: collection.coin + amount } });
  return amount;
}

export function resetAllData() {
  state.save = resetSave(state.data.config);
  state.confirmedLineup = null;
}
