// =========================================
// matchSelect.js : 빠른 경기 — 상대 팀 고르기 (v0.7)
// =========================================
import { el } from './dom.js';
import { getState, getEffectiveCard, startMatch } from '../core/state.js';
import { validateLineup } from '../engine/lineupRules.js';
import { getTeamOvr, getCardOvr } from '../engine/ovr.js';
import { buildMyTeam, buildOpponentTeam } from '../engine/teamBuilder.js';
import { findSynergies } from '../engine/synergy.js';

/**
 * @param {{ goTo: (screen: string) => void }} ctx
 */
export function renderMatchSelect({ goTo }) {
  const { data, lineup } = getState();
  const result = validateLineup(lineup, data);
  const myOvr = getTeamOvr(lineup, data, getEffectiveCard);

  const back = el('button', { className: 'back-button', text: '◀ 메인', attrs: { type: 'button' } });
  back.addEventListener('click', () => goTo('mainMenu'));

  const lineupBox = el('section', { className: `my-lineup${result.canConfirm ? '' : ' my-lineup--bad'}` }, [
    el('div', { className: 'my-lineup__head' }, [
      el('h2', { className: 'my-lineup__title', text: '내 라인업' }),
      el('span', { className: 'num', text: `OVR ${myOvr ?? '-'} · 코스트 ${result.totalCost}/${result.costLimit}` })
    ]),
    el('p', { className: 'my-lineup__names', text: data.config.positions.map((p) => `${p} ${lineup[p] ? data.playersById[data.cardsById[lineup[p]].playerId].nameKo : '-'}`).join(' · ') }),
    result.canConfirm ? null : el('p', { className: 'my-lineup__problem', text: `경기를 하려면 라인업을 고쳐 주세요: ${result.problems.join(' ')}` }),
    createGoLineup(goTo)
  ].filter(Boolean));

  const list = el('ul', { className: 'opponent-list' }, data.teams.map((teamDef) => {
    const team = buildOpponentTeam(teamDef, data);
    const ovr = averageOvr(team, data);
    const start = el('button', {
      className: 'menu-button opponent__start',
      attrs: { type: 'button', disabled: !result.canConfirm }
    }, ['경기 시작', el('span', { className: 'menu-button__tag', text: result.canConfirm ? '▶' : '라인업 확인 필요' })]);
    start.addEventListener('click', () => {
      const home = buildMyTeam(lineup, getEffectiveCard, data, data.match, getState().save.coach);
      startMatch(home, team, teamDef.teamId);
      goTo('match');
    });
    return el('li', {}, [
      el('article', { className: 'opponent', attrs: { style: `--team:${teamDef.color};--trim:${teamDef.trim}` } }, [
        el('div', { className: 'opponent__band', attrs: { 'aria-hidden': 'true' } }),
        el('div', { className: 'opponent__body' }, [
          el('p', { className: 'opponent__stars', text: `${'★'.repeat(teamDef.difficulty)}${'☆'.repeat(4 - teamDef.difficulty)} 난이도 ${teamDef.difficulty}` }),
          el('h2', { className: 'opponent__name num', text: teamDef.name }),
          el('p', { className: 'opponent__sub', text: `${teamDef.nameKo} · 팀 OVR ${ovr}` }),
          el('p', { className: 'opponent__ai', text: `AI 성향: ${data.match.ai.styles[teamDef.style]?.label ?? teamDef.style} · AI 실력 ${Math.round((data.match.ai.skillByDifficulty[teamDef.difficulty] ?? 0.5) * 100)}%` }),
          el('p', { className: 'opponent__ai', text: `감독: ${data.coachesById?.[teamDef.coach]?.nameKo ?? '없음'} · 공격 전략: ${data.match.strategies?.list[teamDef.strategy]?.label ?? '균형'}` }),
          createTeamRecord(teamDef, data),
          el('p', { className: 'opponent__roster', text: data.config.positions.map((p) => `${p} ${team.roster[p].player.nameKo}`).join(' · ') }),
          createOpponentSynergies(team, data), // v1.2
          start
        ])
      ])
    ]);
  }));

  return el('main', { className: 'match-select' }, [
    el('header', { className: 'lineup__header' }, [
      back,
      el('h1', { className: 'lineup__title', text: '빠른 경기' }),
      el('p', { className: 'lineup__hint', text: '상대 팀을 고르면 바로 경기가 시작돼요. 팀 이름은 모두 가상의 팀이에요.' })
    ]),
    el('div', { className: 'match-select__body' }, [lineupBox, list])
  ]);
}

/** 이 팀 상대 전적과 보상 안내 (v1.0) */
function createTeamRecord(teamDef, data) {
  const record = getState().save.records.byTeam[teamDef.teamId] ?? { wins: 0, losses: 0 };
  const coin = data.rewards.coin[String(teamDef.difficulty)];
  const bonus = record.wins > 0 ? '' : ` · 첫 승 보너스 +${data.rewards.firstWinBonus.coin} Coin`;
  return el('p', { className: 'opponent__record' }, [
    el('span', { text: `상대 전적 ${record.wins}승 ${record.losses}패` }),
    el('span', { className: 'opponent__reward', text: `승리 ${coin.win} · 패배 ${coin.loss} Coin${bonus}` })
  ]);
}

function createGoLineup(goTo) {
  const button = el('button', { className: 'chip-button', text: '팀 편성으로', attrs: { type: 'button' } });
  button.addEventListener('click', () => goTo('lineup'));
  return button;
}

function averageOvr(team, data) {
  const values = Object.values(team.roster).map((m) => getCardOvr(m.card, m.player, data.config));
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

/** 상대 팀 시너지 · 팀 케미 (v1.2) */
function createOpponentSynergies(team, data) {
  const names = findSynergies(team.roster, data.synergies, data.franchisesById).map((syn) => syn.name);
  return el('p', { className: 'opponent__synergy', text: names.length ? `⚭ ${names.join(' · ')}` : '⚭ 시너지 없음' });
}
