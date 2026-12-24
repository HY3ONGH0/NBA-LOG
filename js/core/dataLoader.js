// =========================================
// dataLoader.js : data 폴더의 JSON 파일을 불러온다.
// =========================================
import { getPackPool } from '../engine/packs.js';

// 불러올 파일 목록. 새 데이터 파일이 생기면 여기에 추가한다.
const DATA_FILES = {
  config: 'data/config.json',
  players: 'data/players.json',
  cards: 'data/cards.json',
  skills: 'data/skills.json',
  legacies: 'data/legacies.json',
  coaches: 'data/coaches.json',
  synergies: 'data/synergies.json',
  franchises: 'data/franchises.json',
  packs: 'data/packs.json',
  growth: 'data/growth.json',
  teams: 'data/teams.json',
  match: 'data/match.json',
  rewards: 'data/rewards.json'
};

/**
 * JSON 파일 하나를 불러온다. 실패하면 어떤 파일이 문제인지 알려 주는 오류를 던진다.
 * @param {string} path
 */
async function loadJson(path) {
  let response;
  try {
    response = await fetch(path, { cache: 'no-cache' });
  } catch (error) {
    throw new Error(`${path} 파일을 불러오지 못했습니다. (네트워크 오류: ${error.message})`);
  }
  if (!response.ok) {
    throw new Error(`${path} 파일을 불러오지 못했습니다. (HTTP ${response.status})`);
  }
  try {
    return await response.json();
  } catch (error) {
    throw new Error(`${path} 파일의 JSON 형식이 잘못되었습니다. (${error.message})`);
  }
}

/**
 * 게임에 필요한 데이터를 모두 불러오고, id로 빨리 찾을 수 있게 정리한다.
 * @returns {Promise<object>} { config, players, cards, skills, franchises, playersById, cardsById, skillsById, franchisesById }
 */
export async function loadGameData() {
  const names = Object.keys(DATA_FILES);
  const results = await Promise.all(names.map((name) => loadJson(DATA_FILES[name])));
  const data = {};
  names.forEach((name, index) => {
    data[name] = results[index];
  });

  data.playersById = indexBy(data.players, 'playerId');
  data.cardsById = indexBy(data.cards, 'cardId');
  data.skillsById = indexBy(data.skills, 'skillId');
  data.franchisesById = indexBy(data.franchises, 'teamId');
  data.coachesById = indexBy(data.coaches, 'coachId');

  validateCards(data);
  validateSkills(data);
  validateSynergies(data);
  validatePacks(data);
  validateTeams(data);
  validatePlayers(data);
  validateCoaches(data);
  // 경기 엔진은 규칙(match.json)만 받으므로, 스킬 정의를 규칙에 붙여 준다 (v1.1)
  data.match.skills = data.skillsById;
  data.match.synergies = data.synergies; // 시너지 · 팀 케미 (v1.2)
  data.match.franchises = data.franchisesById;
  data.match.legacies = buildLegacies(data.legacies); // Legacy (v1.5): 액티브 스킬처럼 쓰는 레전드 전용 능력
  data.match.coaches = data.coachesById; // 감독 (v1.7)
  return data;
}

/**
 * 카드 데이터가 다른 파일과 잘 이어지는지 검사한다.
 * 잘못되면 어떤 카드의 어떤 값이 문제인지 화면에 보이도록 오류를 던진다.
 */
function validateCards(data) {
  const statKeys = Object.values(data.config.statGroups).flat();
  data.statKeys = statKeys;
  if (data.growth.breakthroughCosts.length < data.growth.maxBreakthrough) {
    throw new Error(`growth.json의 breakthroughCosts가 ${data.growth.maxBreakthrough}개 있어야 합니다.`);
  }
  for (const card of data.cards) {
    const where = `cards.json의 ${card.cardId}`;
    if (!data.playersById[card.playerId]) {
      throw new Error(`${where}가 없는 선수(${card.playerId})를 가리킵니다.`);
    }
    if (!data.franchisesById[card.team]) {
      throw new Error(`${where}의 팀(${card.team})이 franchises.json에 없습니다.`);
    }
    if (!data.config.rarities.includes(card.rarity)) {
      throw new Error(`${where}의 희귀도(${card.rarity})가 config.json의 rarities에 없습니다.`);
    }
    for (const skillId of card.skills) {
      if (!data.skillsById[skillId]) {
        throw new Error(`${where}의 스킬(${skillId})이 skills.json에 없습니다.`);
      }
    }
    for (const key of statKeys) {
      if (typeof card.stats[key] !== 'number') {
        throw new Error(`${where}에 능력치 ${key}가 없습니다.`);
      }
    }
  }
}

/**
 * 팩 확률 합이 100인지, 확률이 있는 희귀도의 카드가 팩에 실제로 있는지,
 * 시작 카드가 실제로 있는지 검사한다. (화면에 보이는 확률 = 실제 확률이 되도록)
 */
function validatePacks(data) {
  for (const pack of data.packs) {
    const total = Object.values(pack.rates).reduce((sum, rate) => sum + rate, 0);
    if (Math.abs(total - 100) > 0.001) {
      throw new Error(`packs.json의 ${pack.packId} 확률 합이 ${total}입니다. 100이 되어야 합니다.`);
    }
    const pool = getPackPool(pack, data.cards);
    for (const [rarity, rate] of Object.entries(pack.rates)) {
      if (rate > 0 && !pool.some((card) => card.rarity === rarity)) {
        throw new Error(`packs.json의 ${pack.packId}에 ${rarity} 확률(${rate}%)이 있지만 나올 수 있는 ${rarity} 카드가 없습니다.`);
      }
    }
  }
  for (const cardId of data.config.economy.starterCards) {
    if (!data.cardsById[cardId]) {
      throw new Error(`config.json의 시작 카드(${cardId})가 cards.json에 없습니다.`);
    }
  }
}

// 스킬 해석기(js/engine/skills.js)가 아는 효과 종류
const SKILL_EFFECTS = ['prob', 'tightResist', 'assist', 'team', 'defense', 'block', 'blockResist', 'rebound', 'andOne', 'freeThrow', 'stop', 'fatigueResist', 'confidence', 'momentum'];
const SKILL_ACTIONS = ['three', 'mid', 'layup', 'dunk', 'drive', 'pass', 'shot', 'play'];

/** skills.json의 조건 + 효과가 해석기가 아는 모양인지 검사한다 (v1.1) */
function validateSkills(data) {
  for (const skill of data.skills) {
    const where = `skills.json의 ${skill.skillId}`;
    if (!['passive', 'active'].includes(skill.type)) throw new Error(`${where}의 type(${skill.type})은 passive 또는 active여야 합니다.`);
    if (skill.type === 'active' && (!(skill.uses > 0) || !['offense', 'defense'].includes(skill.side))) {
      throw new Error(`${where}: 액티브 스킬은 uses(1 이상)와 side(offense · defense)가 있어야 합니다.`);
    }
    for (const effect of skill.effects ?? []) {
      if (!SKILL_EFFECTS.includes(effect.type)) throw new Error(`${where}의 효과 종류(${effect.type})를 모릅니다.`);
      if (typeof effect.value !== 'number') throw new Error(`${where}의 ${effect.type} 효과에 숫자 value가 없습니다.`);
      const unknown = (effect.actions ?? []).find((id) => !SKILL_ACTIONS.includes(id));
      if (unknown) throw new Error(`${where}의 행동(${unknown})을 모릅니다.`);
    }
  }
}

/** synergies.json 검사 (v1.2): 선수 조합은 있는 선수인지, 효과는 스킬과 같은 모양인지 */
function validateSynergies(data) {
  const { chemistry, synergies } = data.synergies;
  const groups = [...chemistry.levels.map((level) => ({ where: `팀 케미 Lv${level.level}`, effects: level.effects })), ...synergies.map((syn) => ({ where: syn.synergyId, effects: syn.effects }))];
  for (const syn of synergies) {
    if (!syn.players && !syn.condition) throw new Error(`synergies.json의 ${syn.synergyId}에 players나 condition이 있어야 합니다.`);
    const unknown = (syn.players ?? []).find((id) => !data.playersById[id]);
    if (unknown) throw new Error(`synergies.json의 ${syn.synergyId}가 없는 선수(${unknown})를 가리킵니다.`);
  }
  for (const { where, effects } of groups) {
    for (const effect of effects) {
      if (!SKILL_EFFECTS.includes(effect.type) || typeof effect.value !== 'number') throw new Error(`synergies.json ${where}의 효과(${effect.type})가 잘못됐습니다.`);
      const bad = (effect.actions ?? []).find((id) => !SKILL_ACTIONS.includes(id));
      if (bad) throw new Error(`synergies.json ${where}의 행동(${bad})을 모릅니다.`);
    }
  }
}

/** 상대 팀의 카드가 모두 있는지, 다섯 포지션이 다 채워졌는지 검사한다. */
function validateTeams(data) {
  for (const team of data.teams) {
    for (const position of data.config.positions) {
      const entry = team.roster[position];
      if (!entry || !data.cardsById[entry.cardId]) {
        throw new Error(`teams.json의 ${team.teamId} 팀 ${position} 카드(${entry?.cardId})가 없습니다.`);
      }
    }
    // 벤치 (v1.3): 최대 벤치 칸 수까지, 카드가 있어야 한다
    const bench = team.bench ?? [];
    if (bench.length > (data.config.benchSlots ?? []).length) throw new Error(`teams.json의 ${team.teamId} 팀 벤치가 너무 많습니다.`);
    for (const entry of bench) {
      if (!data.cardsById[entry.cardId]) throw new Error(`teams.json의 ${team.teamId} 팀 벤치 카드(${entry.cardId})가 없습니다.`);
    }
  }
}

/** 감독 (v1.7): 효과 종류 · 칸 · 주 전략, 상대 팀 감독 · 처음 감독이 있는지 */
function validateCoaches(data) {
  const strategies = data.match.strategies?.list ?? {};
  for (const coach of data.coaches) {
    const where = `coaches.json의 ${coach.coachId}`;
    if (coach.favoredStrategy && !strategies[coach.favoredStrategy]) throw new Error(`${where}의 주 전략(${coach.favoredStrategy})이 없습니다.`);
    for (const effect of coach.effects ?? []) {
      if (!SKILL_EFFECTS.includes(effect.type) || typeof effect.value !== 'number') throw new Error(`${where}의 효과(${effect.type})가 잘못됐습니다.`);
      if (effect.positions?.some((p) => !data.config.positions.includes(p))) throw new Error(`${where}의 칸(${effect.positions})이 잘못됐습니다.`);
    }
  }
  for (const team of data.teams) {
    if (team.coach && !data.coachesById[team.coach]) throw new Error(`teams.json의 ${team.teamId} 팀 감독(${team.coach})이 없습니다.`);
    if (team.strategy && !strategies[team.strategy]) throw new Error(`teams.json의 ${team.teamId} 팀 전략(${team.strategy})이 없습니다.`);
  }
  const starter = data.config.economy.starterCoach;
  if (starter && !data.coachesById[starter]) throw new Error(`config.json의 처음 감독(${starter})이 없습니다.`);
}

function indexBy(list, key) {
  const map = {};
  for (const item of list) map[item[key]] = item;
  return map;
}

/**
 * Legacy (v1.5): legacies.json 한 줄 → 액티브 스킬 모양. 경기당 1번, 공격 때, 클러치 타임에만.
 * skillId는 카드 스킬과 겹치지 않게 legacy_ 를 붙인다. (legacyId로 찾는다)
 */
function buildLegacies(list) {
  const result = {};
  for (const legacy of list) {
    result[legacy.legacyId] = {
      ...legacy,
      skillId: `legacy_${legacy.legacyId}`,
      type: 'active',
      legacy: true,
      uses: 1,
      side: 'offense',
      requires: { clutch: true },
      requiresText: '클러치 타임에만'
    };
  }
  return result;
}

/** players.json 검사 (v1.5): clutch 수치 · 성격 · Legacy가 있는 값인지 */
function validatePlayers(data) {
  const traits = data.match.personality ?? {};
  const legacies = new Set(data.legacies.map((l) => l.legacyId));
  for (const player of data.players) {
    const where = `players.json의 ${player.playerId}`;
    if (player.clutch !== undefined && !(player.clutch >= 0 && player.clutch <= 100)) throw new Error(`${where}의 clutch는 0~100이어야 합니다.`);
    for (const id of player.personality ?? []) {
      if (!traits[id]) throw new Error(`${where}의 성격(${id})이 match.json의 personality에 없습니다.`);
    }
    if (player.legacyId && !legacies.has(player.legacyId)) throw new Error(`${where}의 Legacy(${player.legacyId})가 legacies.json에 없습니다.`);
  }
  for (const legacy of data.legacies) {
    const where = `legacies.json의 ${legacy.legacyId}`;
    if (data.playersById[legacy.playerId]?.legacyId !== legacy.legacyId) throw new Error(`${where}의 선수(${legacy.playerId})에게 legacyId가 없습니다.`);
    for (const effect of legacy.effects ?? []) {
      if (!SKILL_EFFECTS.includes(effect.type) || typeof effect.value !== 'number') throw new Error(`${where}의 효과(${effect.type})가 잘못됐습니다.`);
      const bad = (effect.actions ?? []).find((id) => !SKILL_ACTIONS.includes(id));
      if (bad) throw new Error(`${where}의 행동(${bad})을 모릅니다.`);
    }
  }
}
