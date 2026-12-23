// =========================================
// lineupRules.js : 라인업 규칙 계산 (DOM 접근 없음, 순수 함수)
// =========================================

/**
 * 선수가 해당 포지션에 얼마나 맞는지.
 * @returns {'main'|'sub'|'other'}
 */
export function getPositionFit(player, position) {
  if (player.positions.main === position) return 'main';
  if (player.positions.sub.includes(position)) return 'sub';
  return 'other';
}

/** 라인업의 모든 칸: 주전 5칸 + 벤치 칸 (v1.3) */
export function allSlots(config) {
  return [...config.positions, ...(config.benchSlots ?? [])];
}

/** 벤치 칸인가 (v1.3) */
export function isBenchSlot(config, slot) {
  return (config.benchSlots ?? []).includes(slot);
}

/** 라인업 전체 코스트 합 (벤치 포함). */
export function getTotalCost(lineup, cardsById) {
  let total = 0;
  for (const cardId of Object.values(lineup)) {
    if (cardId) total += cardsById[cardId].cost;
  }
  return total;
}

/**
 * 라인업 상태를 검사한다.
 * @returns {{ totalCost:number, costLimit:number, filled:number, slots:number,
 *            isFull:boolean, isOverCost:boolean, duplicatePlayerIds:string[],
 *            canConfirm:boolean, problems:string[] }}
 */
export function validateLineup(lineup, data) {
  const { cardsById, playersById, config } = data;
  const positions = config.positions;
  const costLimit = config.teamCostLimit;
  const totalCost = getTotalCost(lineup, cardsById);

  const filled = positions.filter((p) => lineup[p]).length;
  const isFull = filled === positions.length;
  // 같은 선수 검사는 벤치까지 (v1.3)
  const cardIds = allSlots(config).map((p) => lineup[p]).filter(Boolean);
  const benchFilled = (config.benchSlots ?? []).filter((p) => lineup[p]).length;
  const isOverCost = totalCost > costLimit;

  // 같은 선수(다른 시즌 카드 포함)가 두 번 들어갔는지
  const seen = new Set();
  const duplicates = new Set();
  for (const cardId of cardIds) {
    const playerId = cardsById[cardId].playerId;
    if (seen.has(playerId)) duplicates.add(playerId);
    seen.add(playerId);
  }
  const duplicatePlayerIds = [...duplicates];

  const problems = [];
  if (isOverCost) problems.push(`코스트가 ${totalCost - costLimit} 초과했어요. (${totalCost}/${costLimit})`);
  for (const playerId of duplicatePlayerIds) {
    problems.push(`${playersById[playerId].nameKo} 선수가 두 칸에 들어가 있어요. (벤치 포함)`);
  }
  if (!isFull) {
    const empty = positions.filter((p) => !lineup[p]);
    problems.push(`${empty.join(', ')} 칸이 비어 있어요.`);
  }

  return {
    totalCost,
    costLimit,
    filled,
    slots: positions.length,
    benchFilled,
    benchSlots: (config.benchSlots ?? []).length,
    isFull,
    isOverCost,
    duplicatePlayerIds,
    canConfirm: problems.length === 0,
    problems
  };
}

/**
 * 어떤 칸에 카드를 넣었을 때 어떻게 되는지 미리 계산한다. (후보 목록 표시용)
 * - 같은 카드가 다른 칸에 있으면 넣을 수 없다 (blocked).
 * - 코스트 초과, 같은 선수 중복은 넣을 수는 있지만 경고(warning)한다.
 * @returns {{ blocked:boolean, warning:boolean, costAfter:number, note:string }}
 */
export function previewPlacement(lineup, position, cardId, data) {
  const { cardsById, config } = data;
  const card = cardsById[cardId];

  const slots = allSlots(config);
  const otherSlot = slots.find((p) => p !== position && lineup[p] === cardId);
  if (otherSlot) {
    return { blocked: true, warning: false, costAfter: 0, note: `이미 ${otherSlot} 칸에 있어요` };
  }

  const nextLineup = { ...lineup, [position]: cardId };
  const costAfter = getTotalCost(nextLineup, cardsById);

  const samePlayerSlot = slots.find((p) => {
    const otherId = lineup[p];
    return p !== position && otherId && cardsById[otherId].playerId === card.playerId;
  });
  if (samePlayerSlot) {
    return { blocked: false, warning: true, costAfter, note: `같은 선수가 ${samePlayerSlot} 칸에 있어요` };
  }
  if (costAfter > config.teamCostLimit) {
    return { blocked: false, warning: true, costAfter, note: `코스트 초과 · ${costAfter}/${config.teamCostLimit}` };
  }
  return { blocked: false, warning: false, costAfter, note: `넣으면 ${costAfter}/${config.teamCostLimit}` };
}
