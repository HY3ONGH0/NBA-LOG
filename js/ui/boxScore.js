// =========================================
// boxScore.js : 경기 결과의 선수별 기록 표 (v1.0)
// =========================================
import { el } from './dom.js';

const COLUMNS = [
  { key: 'pts', label: '득점' },
  { key: 'fg', label: '야투' },
  { key: 'three', label: '3점' },
  { key: 'ast', label: '어시' },
  { key: 'reb', label: '리바' },
  { key: 'stl', label: '스틸' },
  { key: 'blk', label: '블록' },
  { key: 'tov', label: '턴오버' }
];

/**
 * @param {object} match - 끝난 경기
 * @param {'home'|'away'} side
 * @param {string|null} mvpSlot - MVP 표시할 포지션
 */
export function createBoxScore(match, side, mvpSlot = null) {
  const team = match.teams[side];
  const rows = Object.entries(match.box[side]).map(([slot, stat]) => {
    const isMvp = slot === mvpSlot;
    const cells = {
      pts: stat.pts,
      fg: `${stat.fgm}/${stat.fga}`,
      three: `${stat.tpm}/${stat.tpa}`,
      ast: stat.ast,
      reb: stat.reb,
      stl: stat.stl ?? 0,
      blk: stat.blk ?? 0,
      tov: stat.tov
    };
    return el('tr', { className: isMvp ? 'box-score__mvp' : '' }, [
      el('th', { attrs: { scope: 'row' } }, [
        el('span', { className: 'box-score__slot', text: slot }),
        team.roster[slot].player.nameKo,
        isMvp ? el('span', { className: 'box-score__badge num', text: 'MVP' }) : null
      ].filter(Boolean)),
      ...COLUMNS.map((column) => el('td', { text: String(cells[column.key]) }))
    ]);
  });

  return el('div', { className: 'box-score' }, [
    el('table', {}, [
      el('caption', { text: `${side === 'home' ? '내 팀' : team.nameKo} 기록` }),
      el('thead', {}, [el('tr', {}, [el('th', { text: '선수', attrs: { scope: 'col' } }), ...COLUMNS.map((c) => el('th', { text: c.label, attrs: { scope: 'col' } }))])]),
      el('tbody', {}, rows)
    ])
  ]);
}
