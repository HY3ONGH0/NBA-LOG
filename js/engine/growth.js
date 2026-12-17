// =========================================
// growth.js : 카드 성장 계산 (DOM 접근 없음, 순수 함수)
// 숫자는 모두 data/growth.json에서 가져온다.
// entry = 저장 데이터의 카드 한 장 { level, exp, breakthrough, dupes, ex }
// =========================================

const MAX_STAT = 99;

/** 지금 한계 돌파 단계에서 올릴 수 있는 최대 레벨 */
export function getLevelCap(entry, growth) {
  return growth.levelCapBase + entry.breakthrough * growth.levelCapPerBreakthrough;
}

/** 게임 전체 최대 레벨 (최대 돌파 기준) */
export function getMaxLevel(growth) {
  return growth.levelCapBase + growth.maxBreakthrough * growth.levelCapPerBreakthrough;
}

/** level에서 다음 레벨까지 필요한 경험치 */
export function getExpToNext(level, growth) {
  return growth.expCurve.base + (level - 1) * growth.expCurve.perLevel;
}

/**
 * 경험치를 더한다. 레벨 상한에 닿으면 남은 경험치는 버린다.
 * @returns {{ entry: object, levelsGained: number, wasted: number }}
 */
export function addExp(entry, amount, growth) {
  const cap = getLevelCap(entry, growth);
  let { level, exp } = entry;
  let rest = amount;
  let levelsGained = 0;
  while (rest > 0 && level < cap) {
    const need = getExpToNext(level, growth) - exp;
    if (rest >= need) {
      rest -= need;
      level += 1;
      exp = 0;
      levelsGained += 1;
    } else {
      exp += rest;
      rest = 0;
    }
  }
  return { entry: { ...entry, level, exp }, levelsGained, wasted: rest };
}

/** 훈련(Shard → 경험치)을 할 수 있는지 */
export function canTrain(entry, shard, growth) {
  if (entry.level >= getLevelCap(entry, growth)) {
    return entry.breakthrough >= growth.maxBreakthrough
      ? { ok: false, reason: '최대 레벨이에요' }
      : { ok: false, reason: '레벨 상한 · 한계 돌파가 필요해요' };
  }
  if (shard < growth.training.shardCost) {
    return { ok: false, reason: `Shard가 ${growth.training.shardCost - shard} 부족해요` };
  }
  return { ok: true, reason: '' };
}

/** 다음 한계 돌파 비용. 최대 돌파면 null */
export function getBreakthroughCost(entry, growth) {
  return growth.breakthroughCosts[entry.breakthrough] ?? null;
}

/** 한계 돌파를 할 수 있는지: 레벨 상한 도달 + 중복 카드 + Shard */
export function canBreakthrough(entry, shard, growth) {
  const cost = getBreakthroughCost(entry, growth);
  if (!cost || entry.breakthrough >= growth.maxBreakthrough) return { ok: false, reason: '최대 돌파예요' };
  if (entry.level < getLevelCap(entry, growth)) {
    return { ok: false, reason: `레벨 ${getLevelCap(entry, growth)} 도달 필요` };
  }
  if (entry.dupes < cost.dupes) return { ok: false, reason: `중복 카드가 ${cost.dupes - entry.dupes}장 부족해요` };
  if (shard < cost.shard) return { ok: false, reason: `Shard가 ${cost.shard - shard} 부족해요` };
  return { ok: true, reason: '' };
}

/** 한계 돌파 결과 (중복 카드를 쓰고 단계 +1). Shard는 호출한 쪽에서 뺀다. */
export function applyBreakthrough(entry, growth) {
  const cost = getBreakthroughCost(entry, growth);
  return { ...entry, breakthrough: entry.breakthrough + 1, dupes: entry.dupes - cost.dupes };
}

/** EX 각성을 할 수 있는지: 최대 돌파 + 최대 레벨 + Shard */
export function canAwaken(entry, shard, growth) {
  if (entry.ex) return { ok: false, reason: '이미 EX예요' };
  if (entry.breakthrough < growth.maxBreakthrough || entry.level < getMaxLevel(growth)) {
    return { ok: false, reason: `최대 돌파 + 레벨 ${getMaxLevel(growth)} 필요` };
  }
  if (shard < growth.ex.shardCost) return { ok: false, reason: `Shard가 ${growth.ex.shardCost - shard} 부족해요` };
  return { ok: true, reason: '' };
}

/** 잠재력이 열렸는지 */
export function isPotentialOpen(entry, growth) {
  return entry.breakthrough >= growth.potential.unlockAtBreakthrough;
}

/**
 * 잠재력으로 오르는 능력치: 그 카드에서 가장 높은 능력치 몇 개 (카드의 개성)
 * 이미 99인 능력치는 더 오를 수 없으니 빼고 고른다. 같은 값이면 statKeys 순서를 따른다.
 */
export function getPotentialStats(card, growth, statKeys) {
  return statKeys
    .filter((key) => card.stats[key] < MAX_STAT)
    .sort((a, b) => card.stats[b] - card.stats[a] || statKeys.indexOf(a) - statKeys.indexOf(b))
    .slice(0, growth.potential.topStats);
}

/**
 * 성장이 반영된 능력치.
 * 레벨 보너스 + 돌파 보너스(모든 능력치) + 잠재력(강점 능력치) + EX(모든 능력치), 최대 99
 * @returns {{ stats: object, bonus: object }} bonus: 능력치마다 오른 양
 */
export function getGrownStats(card, entry, growth, statKeys) {
  const common = Math.floor((entry.level - 1) * growth.statBonusPerLevel)
    + entry.breakthrough * growth.statBonusPerBreakthrough
    + (entry.ex ? growth.ex.statBonus : 0);
  const potential = isPotentialOpen(entry, growth) ? getPotentialStats(card, growth, statKeys) : [];
  const stats = {};
  const bonus = {};
  for (const key of statKeys) {
    const extra = common + (potential.includes(key) ? growth.potential.bonus : 0);
    stats[key] = Math.min(MAX_STAT, card.stats[key] + extra);
    bonus[key] = stats[key] - card.stats[key];
  }
  return { stats, bonus };
}

/** 카드 진화 단계: 'base' | 'holo' | 'prism' | 'ex' */
export function getEvolutionStage(entry, growth) {
  if (entry.ex) return { id: 'ex', label: 'EX' };
  let stage = growth.stages[0];
  for (const candidate of growth.stages) {
    if (entry.breakthrough >= candidate.fromBreakthrough) stage = candidate;
  }
  return stage;
}
