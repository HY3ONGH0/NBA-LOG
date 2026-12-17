// =========================================
// rng.js : 시드 기반 난수. 게임의 모든 무작위는 이 파일을 거친다.
// 같은 시드 → 항상 같은 결과 (팩 결과를 다시 계산해도 똑같이 나온다)
// =========================================

/**
 * 시드로 난수 생성기를 만든다. (mulberry32 알고리즘)
 * @param {number} seed - 32비트 정수
 */
export function createRng(seed) {
  let a = seed >>> 0;

  /** 0 이상 1 미만의 실수 */
  function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** min 이상 max 이하의 정수 */
  function int(min, max) {
    return min + Math.floor(next() * (max - min + 1));
  }

  /** 배열에서 하나 고르기 */
  function pick(list) {
    return list[Math.floor(next() * list.length)];
  }

  /**
   * 가중치로 하나 고르기.
   * @param {Record<string, number>} weights - 예: { Common: 70, Rare: 25 }
   * @returns {string} 고른 키
   */
  function weighted(weights) {
    const entries = Object.entries(weights).filter(([, w]) => w > 0);
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let roll = next() * total;
    for (const [key, w] of entries) {
      roll -= w;
      if (roll < 0) return key;
    }
    return entries[entries.length - 1][0];
  }

  return { next, int, pick, weighted };
}

/**
 * 여러 값을 섞어 시드 하나를 만든다. 예: hashSeed(saveSeed, 'pack', 3)
 * @returns {number} 32비트 정수
 */
export function hashSeed(...parts) {
  const text = parts.join('|');
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 새 저장 데이터를 만들 때 한 번만 쓰는 처음 시드 */
export function createSeed() {
  if (globalThis.crypto?.getRandomValues) {
    return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
  }
  return (Date.now() ^ 0x9e3779b9) >>> 0;
}
