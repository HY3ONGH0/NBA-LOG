// =========================================
// sprite.js : 도트 선수 캐릭터 (16 x 20 칸)
// 공용 몸체에 머리 · 수염 · 헤드밴드 · 피부색 · 유니폼 색 파츠를 얹어 만든다.
// 실제 사진이 아닌 자체 디자인이며, 그림은 요소 하나의 box-shadow로 그린다.
// =========================================
import { el } from './dom.js';

// 글자 하나 = 한 칸. O 테두리, S 피부, E 눈, M 입, J 유니폼, N 유니폼 줄, K 바지, W 신발
const BODY = [
  '................', '....OOOOOOOO....', '...OSSSSSSSSO...', '..OSSSSSSSSSSO..', '..OSSSSSSSSSSO..',
  '..OSSESSSSESSO..', '.OSSSESSSSESSSO.', '..OSSSSSSSSSSO..', '..OSSSSMMSSSSO..', '...OSSSSSSSSO...',
  '....OOSSSSOO....', '..OOJJJJJJJJOO..', '.OSOJJJNNJJJOSO.', '.OSOJJJNNJJJOSO.', '.OSOJJJJJJJJOSO.',
  '..OOKKKKKKKKOO..', '....OKKOOKKO....', '....OSSO.OSSO...', '....OWWO.OWWO...', '....OOOO.OOOO...'
];
const HAIR = {
  bald: {},
  buzz: { 0: '.....OOOOOO.....', 1: '....OHHHHHHO....', 2: '...OHHHHHHHHO...' },
  short: { 0: '....OOOOOOOO....', 1: '...OHHHHHHHHO...', 2: '..OHHHHHHHHHHO..', 3: '..OHSSSSSSSSHO..' },
  medium: { 0: '....OOOOOOOO....', 1: '...OHHHHHHHHO...', 2: '..OHHHHHHHHHHO..', 3: '..OHHHHHHHHHHO..', 4: '..OHSSSSSSSSHO..', 5: '..OHSESSSSESHO..' }
};
const BEARD = {
  none: {},
  mustache: { 7: '..OSSSBBBBSSSO..' },
  goatee: { 9: '...OSSSBBSSSO...' },
  full: { 7: '..OBSSSSSSSSBO..', 8: '..OBBSSMMSSBBO..', 9: '...OBBBBBBBBO...' }
};
const SKIN = { light: '#F1C7A0', tan: '#D9A077', brown: '#A86B45', dark: '#7A4A2C', deep: '#5A3520' };
const DEFAULT_LOOK = { skin: 'brown', hair: 'short', hairColor: '#1A1410', beard: 'none', headband: false };

/**
 * 도트 캐릭터 요소를 만든다.
 * @param {object} look - players.json의 look { skin, hair, hairColor, beard, headband }
 * @param {{ px?: number, jersey: string, trim: string, label?: string }} options
 */
export function createSprite(look, { px = 2, jersey, trim, label = '선수' }) {
  const parts = { ...DEFAULT_LOOK, ...look };
  const rows = BODY.slice();
  const apply = (overrides) => {
    for (const [index, row] of Object.entries(overrides)) rows[index] = row;
  };
  apply(HAIR[parts.hair] || {});
  apply(BEARD[parts.beard] || {});
  if (parts.headband) rows[3] = '..ODDDDDDDDDDO..';

  const palette = {
    O: '#05070B', E: '#05070B', M: '#5A2E1E', S: SKIN[parts.skin] || parts.skin,
    H: parts.hairColor, B: parts.hairColor, D: '#FFFFFF', J: jersey, N: trim, K: jersey, W: '#EEF2F8'
  };
  const shadows = [];
  rows.forEach((row, y) => {
    row.split('').forEach((ch, x) => {
      if (palette[ch]) shadows.push(`${x * px}px ${y * px}px 0 0 ${palette[ch]}`);
    });
  });

  return el('span', {
    className: 'sprite',
    attrs: { role: 'img', 'aria-label': `${label} 도트 캐릭터`, style: `width:${16 * px}px;height:${20 * px}px` }
  }, [
    el('span', { className: 'sprite__px', attrs: { style: `width:${px}px;height:${px}px;box-shadow:${shadows.join(',')}` } })
  ]);
}
