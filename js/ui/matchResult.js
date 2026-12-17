// =========================================
// matchResult.js : 경기 결과 창 (v0.7, 같은 시드로 다시 v0.8)
// =========================================
import { el } from './dom.js';
import { getState, setMatch } from '../core/state.js';
import { buildOpponentTeam } from '../engine/teamBuilder.js';
import { createMatch } from '../engine/match.js';
import { createSeed } from '../core/rng.js';

/**
 * @param {object} match - 끝난 경기
 */
export function createMatchResult(match, data, { goTo }) {
  const won = match.score.home > match.score.away;
  const again = el('button', { className: 'menu-button result__again', text: '같은 상대와 다시', attrs: { type: 'button' } });
  again.addEventListener('click', () => {
    const teamDef = data.teams.find((t) => t.teamId === getState().matchOpponent);
    setMatch(createMatch({ home: match.teams.home, away: buildOpponentTeam(teamDef, data) }, data.match, createSeed()));
    goTo('match');
  });
  // 같은 시드로 다시: 같은 행동을 고르면 똑같은 경기가 나온다 (v0.8)
  const replay = el('button', { className: 'chip-button', text: `같은 시드로 다시 (#${match.seed})`, attrs: { type: 'button' } });
  replay.addEventListener('click', () => {
    setMatch(createMatch(match.teams, data.match, match.seed));
    goTo('match');
  });
  const select = el('button', { className: 'chip-button', text: '상대 고르기', attrs: { type: 'button' } });
  select.addEventListener('click', () => {
    setMatch(null);
    goTo('matchSelect');
  });
  const menu = el('button', { className: 'chip-button', text: '메인 메뉴', attrs: { type: 'button' } });
  menu.addEventListener('click', () => {
    setMatch(null);
    goTo('mainMenu');
  });

  const dialog = el('section', {
    className: `result ${won ? 'result--win' : 'result--loss'}`,
    attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': '경기 결과' }
  }, [
    el('p', { className: 'result__kicker pixel', text: won ? 'VICTORY' : 'DEFEAT' }),
    el('h2', { className: 'result__title', text: won ? '승리!' : '패배' }),
    el('p', { className: 'result__score pixel', text: `${match.score.home} : ${match.score.away}` }),
    el('p', { className: 'result__teams', text: `${match.teams.home.name} vs ${match.teams.away.name}` }),
    createTopScorers(match),
    el('div', { className: 'result__buttons' }, [again, replay, select, menu])
  ]);
  const backdrop = el('div', { className: 'modal-backdrop' }, [dialog]);
  queueMicrotask(() => again.focus());
  return backdrop;
}

/** 두 팀 득점 1위 */
function createTopScorers(match) {
  const line = (side) => {
    const [slot, stat] = Object.entries(match.box[side]).sort((a, b) => b[1].pts - a[1].pts)[0];
    const name = match.teams[side].roster[slot].player.nameKo;
    return el('li', { text: `${side === 'home' ? '내 팀' : '상대'} 최다 득점: ${name} ${stat.pts}점 (야투 ${stat.fgm}/${stat.fga})` });
  };
  return el('ul', { className: 'result__lines' }, [line('home'), line('away')]);
}
