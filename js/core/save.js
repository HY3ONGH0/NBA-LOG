// =========================================
// save.js : localStorage 저장 · 불러오기 · 버전 변환(마이그레이션)
// =========================================
import { createSeed } from './rng.js';

export const SAVE_KEY = 'basketballLog.save';

// 지금 로그인한 계정의 저장 위치 (v1.05: 계정마다 따로). accounts.js의 saveKeyFor(id)
let activeKey = SAVE_KEY;

export function setActiveSaveKey(key) {
  activeKey = key;
}

export function getActiveSaveKey() {
  return activeKey;
}
export const SAVE_VERSION = 4;

/**
 * 버전별 변환 함수. 저장 구조가 바뀌면 여기에 한 단계씩 추가한다.
 * 예: 2: (save) => { save.newField = 0; return save; }
 */
const MIGRATIONS = {
  // v1.0: 경기 전적이 생겼다
  2: (save) => ({ ...save, records: createRecords() }),
  // v1.3: 라인업에 벤치 칸(B1~B3)이 생겼다. 기본 벤치 카드(config.economy.starterBench)를 없으면 지급하고 벤치에 앉힌다
  3: (save, config, data) => migrateBench(save, config, data),
  // v1.7: 감독이 생겼다. 처음 감독(config.economy.starterCoach)을 앉힌다
  4: (save, config) => ({ ...save, coach: save.coach ?? config?.economy?.starterCoach ?? null })
};

function migrateBench(save, config, data) {
  const cards = { ...(save.collection?.cards ?? {}) };
  const keys = config?.benchSlots ?? ['B1', 'B2', 'B3'];
  const lineup = { ...(save.lineup ?? {}) };
  const used = new Set(Object.values(lineup).filter(Boolean));
  // 코스트 제한을 넘기면 벤치에 앉히지 않는다 (카드는 지급)
  // 같은 선수(다른 시즌 카드)가 이미 있어도 앉히지 않는다
  const costOf = (cardId) => data?.cardsById?.[cardId]?.cost ?? 0;
  const playerOf = (cardId) => data?.cardsById?.[cardId]?.playerId ?? cardId;
  const players = new Set([...used].map(playerOf));
  let total = [...used].reduce((sum, cardId) => sum + costOf(cardId), 0);
  const limit = config?.teamCostLimit ?? Infinity;
  (config?.economy?.starterBench ?? []).forEach((cardId, index) => {
    if (!cards[cardId]) cards[cardId] = createCardEntry();
    const key = keys[index];
    if (!key || lineup[key] || used.has(cardId) || players.has(playerOf(cardId)) || total + costOf(cardId) > limit) return;
    lineup[key] = cardId;
    used.add(cardId);
    players.add(playerOf(cardId));
    total += costOf(cardId);
  });
  for (const key of keys) lineup[key] ??= null;
  return { ...save, collection: { ...(save.collection ?? {}), cards }, lineup };
}

/** 경기 전적 (v1.0). started: 시작한 경기 수 (경기 시드에 쓴다) */
export function createRecords() {
  return { started: 0, matches: 0, wins: 0, losses: 0, byTeam: {} };
}

/** 카드 한 장의 기본 성장 정보 (성장은 v0.65부터 사용) */
export function createCardEntry() {
  return { level: 1, exp: 0, breakthrough: 0, dupes: 0, ex: false };
}

/** 처음 시작하는 저장 데이터 */
export function createNewSave(config) {
  const { economy, positions } = config;
  const cards = {};
  for (const cardId of economy.starterCards) cards[cardId] = createCardEntry();
  const lineup = {};
  for (const position of [...positions, ...(config.benchSlots ?? [])]) lineup[position] = economy.starterLineup[position] ?? null;

  return {
    saveVersion: SAVE_VERSION,
    seed: createSeed(),
    collection: { cards, coin: economy.startingCoin, shard: 0, packsOpened: 0 },
    lineup,
    coach: economy.starterCoach ?? null, // 감독 (v1.7)
    records: createRecords(),
    currentRun: null,
    settings: {}
  };
}

/**
 * 저장 데이터를 불러온다. 없으면 새로 만들고, 망가졌으면 새로 시작한다.
 * @returns {{ save: object, notice: string|null }} notice: 화면에 알려 줄 문장
 */
export function loadSave(config, data) {
  let raw = null;
  try {
    raw = localStorage.getItem(activeKey);
  } catch (error) {
    console.warn('[save] localStorage를 쓸 수 없습니다:', error);
    return { save: createNewSave(config), notice: '이 브라우저에서는 저장을 쓸 수 없어서, 새로고침하면 진행 상황이 사라져요.' };
  }
  if (!raw) {
    const save = createNewSave(config);
    writeSave(save);
    return { save, notice: null };
  }

  try {
    const parsed = JSON.parse(raw);
    const save = normalizeSave(migrateSave(parsed, config, data), config, data);
    writeSave(save);
    return { save, notice: null };
  } catch (error) {
    console.warn('[save] 저장 데이터가 망가져서 새로 시작합니다:', error);
    try {
      localStorage.setItem(`${activeKey}.broken`, raw); // 망가진 저장 데이터를 버리지 않고 옮겨 둠
    } catch (ignore) {
      // 옮겨 두기 실패는 무시 (새로 시작하는 것이 더 중요)
    }
    const save = createNewSave(config);
    writeSave(save);
    return { save, notice: '저장 데이터를 읽지 못해 새로 시작했어요. 망가진 데이터는 따로 보관해 두었어요.' };
  }
}

/**
 * 옛 버전 저장 데이터를 지금 버전으로 바꾼다.
 * @throws 저장 데이터 모양이 아니거나, 지금 게임보다 새 버전이면 오류
 */
export function migrateSave(save, config = null, data = null) {
  if (!save || typeof save !== 'object' || typeof save.saveVersion !== 'number') {
    throw new Error('saveVersion이 없는 데이터');
  }
  if (save.saveVersion > SAVE_VERSION) {
    throw new Error(`더 새 버전(${save.saveVersion})의 저장 데이터`);
  }
  let current = save;
  while (current.saveVersion < SAVE_VERSION) {
    const nextVersion = current.saveVersion + 1;
    const step = MIGRATIONS[nextVersion];
    if (!step) throw new Error(`${nextVersion}버전 변환 방법이 없음`);
    current = { ...step(current, config, data), saveVersion: nextVersion };
  }
  return current;
}

/**
 * 빠진 값을 채우고, 지금 데이터에 없는 카드를 라인업에서 뺀다.
 * (카드 데이터가 바뀌어도 게임이 멈추지 않게)
 */
export function normalizeSave(save, config, data) {
  const fresh = createNewSave(config);
  const collection = { ...fresh.collection, cards: {}, ...save.collection };
  const cards = {};
  for (const [cardId, entry] of Object.entries(save.collection?.cards ?? {})) {
    if (data.cardsById[cardId]) cards[cardId] = { ...createCardEntry(), ...entry };
  }
  collection.cards = cards;
  collection.coin = toCount(collection.coin);
  collection.shard = toCount(collection.shard);
  collection.packsOpened = toCount(collection.packsOpened);

  const lineup = {};
  for (const position of [...config.positions, ...(config.benchSlots ?? [])]) {
    const cardId = save.lineup?.[position] ?? null;
    lineup[position] = cardId && cards[cardId] ? cardId : null;
  }

  return {
    ...fresh,
    ...save,
    seed: Number.isInteger(save.seed) ? save.seed >>> 0 : fresh.seed,
    collection,
    lineup,
    coach: save.coach && data.coachesById?.[save.coach] ? save.coach : fresh.coach, // 없는 감독이면 처음 감독
    records: normalizeRecords(save.records),
    settings: { ...(save.settings ?? {}) }
  };
}

/** 저장한다. 실패해도 게임은 계속된다. */
export function writeSave(save) {
  try {
    localStorage.setItem(activeKey, JSON.stringify(save));
    return true;
  } catch (error) {
    console.error('[save] 저장 실패:', error);
    return false;
  }
}

/** 저장 데이터를 지우고 새 저장 데이터를 만든다. */
export function resetSave(config) {
  try {
    localStorage.removeItem(activeKey);
  } catch (error) {
    console.warn('[save] 지우기 실패:', error);
  }
  const save = createNewSave(config);
  writeSave(save);
  return save;
}

function normalizeRecords(records) {
  const fresh = createRecords();
  if (!records || typeof records !== 'object') return fresh;
  const byTeam = {};
  for (const [teamId, team] of Object.entries(records.byTeam ?? {})) {
    byTeam[teamId] = { wins: toCount(team?.wins), losses: toCount(team?.losses) };
  }
  return {
    started: toCount(records.started),
    matches: toCount(records.matches),
    wins: toCount(records.wins),
    losses: toCount(records.losses),
    byTeam
  };
}

function toCount(value) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
