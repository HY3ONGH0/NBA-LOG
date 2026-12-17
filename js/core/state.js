// =========================================
// state.js : 지금 게임 상태 (메모리에만 보관, 저장은 v0.5부터)
// =========================================

const state = {
  data: null,          // dataLoader가 불러온 데이터
  lineup: null,        // { PG: cardId|null, SG: ..., ... }
  confirmedLineup: null // 확정 버튼을 누른 라인업
};

export function getState() {
  return state;
}

/** 데이터를 넣고, 포지션 목록으로 빈 라인업을 만든다. */
export function initState(data) {
  state.data = data;
  state.lineup = {};
  for (const position of data.config.positions) {
    state.lineup[position] = null;
  }
}

/** 한 칸에 카드를 넣는다. cardId가 null이면 칸을 비운다. */
export function setLineupSlot(position, cardId) {
  state.lineup = { ...state.lineup, [position]: cardId };
  state.confirmedLineup = null; // 바꾸면 다시 확정해야 한다
}

export function confirmLineup() {
  state.confirmedLineup = { ...state.lineup };
}
