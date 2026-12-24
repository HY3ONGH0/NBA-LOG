// =========================================
// matchResult.js : 경기 결과 창 (v0.7, 같은 시드로 다시 v0.8, 보상 · 기록표 · MVP v1.0)
// =========================================
import { el } from './dom.js';
import { getState, getEffectiveCard, setMatch, startMatch, startPracticeMatch, finishMatch } from '../core/state.js';
import { buildMyTeam, buildOpponentTeam } from '../engine/teamBuilder.js';
import { createBoxScore } from './boxScore.js';
import { playedLines } from '../engine/bench.js';

/**
 * @param {object} match - 끝난 경기
 */
export function createMatchResult(match, data, { goTo }) {
  const reward = finishMatch();
  const won = reward.won;

  const again = el('button', { className: 'menu-button result__again', text: '같은 상대와 다시', attrs: { type: 'button' } });
  again.addEventListener('click', () => {
    const opponentId = getState().matchOpponent;
    const teamDef = data.teams.find((t) => t.teamId === opponentId);
    startMatch(rebuildHome(match, data), buildOpponentTeam(teamDef, data), opponentId);
    goTo('match');
  });
  // 같은 시드로 다시: 같은 행동을 고르면 똑같은 경기가 나온다 (v0.8). 연습 경기라 보상 없음 (v1.0)
  const replay = el('button', { className: 'chip-button', text: `같은 시드로 연습 (#${match.seed})`, attrs: { type: 'button', title: '같은 행동을 고르면 똑같은 경기가 나와요. 보상은 없어요.' } });
  replay.addEventListener('click', () => {
    startPracticeMatch(match.startTeams ?? match.teams, match.seed);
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

  const lines = playedLines(match, 'home'); // 뛴 선수 모두 (벤치에서 들어간 선수 포함, v1.3)
  const mvpLine = lines.find((l) => l.key === reward.mvp.slot) ?? lines[0];
  const mvpMember = mvpLine.member;
  const dialog = el('section', {
    className: `result ${won ? 'result--win' : 'result--loss'}`,
    attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': '경기 결과' }
  }, [
    el('p', { className: 'result__kicker num', text: won ? 'VICTORY' : 'DEFEAT' }),
    el('h2', { className: 'result__title', text: won ? '승리!' : '패배' }),
    el('p', { className: 'result__score num', text: `${match.score.home} : ${match.score.away}` }),
    el('p', { className: 'result__teams', text: `${match.teams.home.name} vs ${match.teams.away.name}` }),
    el('p', { className: 'result__mvp', text: `MVP ${mvpMember.player.nameKo} · ${describeLine(mvpLine.line)}` }),
    createRewardPanel(reward, lines, data),
    createBoxScore(match, 'home', reward.mvp.slot),
    el('details', { className: 'result__away' }, [
      el('summary', { text: '상대 팀 기록 보기' }),
      createBoxScore(match, 'away')
    ]),
    el('div', { className: 'result__buttons' }, [again, replay, select, menu])
  ]);
  const backdrop = el('div', { className: 'modal-backdrop' }, [dialog]);
  queueMicrotask(() => again.focus());
  return backdrop;
}

function describeLine(stat) {
  return `${stat.pts}점 · 어시스트 ${stat.ast} · 리바운드 ${stat.reb}`;
}

/** 보상: Coin · Shard · 첫 승 보너스 · 카드 경험치 / 연습 경기 안내 */
function createRewardPanel(reward, lines, data) {
  if (reward.practice) {
    return el('div', { className: 'reward reward--practice' }, [
      el('p', { className: 'reward__title', text: '연습 경기' }),
      el('p', { className: 'reward__note', text: '같은 시드로 다시 한 경기라 전적과 보상이 없어요.' })
    ]);
  }
  const { records } = getState().save;
  const expLines = reward.exp.map((gain) => {
    const line = lines.find((l) => l.key === gain.slot);
    const name = line?.member.player.nameKo ?? '';
    const detail = gain.levelsGained > 0
      ? `LV ${gain.level} (+${gain.levelsGained}) 레벨 업!`
      : gain.amount > gain.wasted ? `LV ${gain.level}` : `LV ${gain.level} · 레벨 상한`;
    return el('li', { className: gain.levelsGained > 0 ? 'reward__exp reward__exp--up' : 'reward__exp' }, [
      el('span', { text: `${line?.bench ? '벤치' : gain.slot} ${name}` }),
      el('span', { text: `+${gain.amount - gain.wasted} EXP · ${detail}` })
    ]);
  });
  return el('div', { className: 'reward' }, [
    el('p', { className: 'reward__title', text: `보상 · 전적 ${records.wins}승 ${records.losses}패` }),
    el('div', { className: 'reward__currency' }, [
      el('span', { className: 'num', text: `+${reward.coin} COIN` }),
      el('span', { className: 'num', text: `+${reward.shard} SHARD` })
    ]),
    reward.firstWin ? el('p', { className: 'reward__bonus', text: `이 팀 상대 첫 승 보너스! (+${data.rewards.firstWinBonus.coin} Coin · +${data.rewards.firstWinBonus.shard} Shard 포함)` }) : null,
    el('ul', { className: 'reward__exps' }, expLines)
  ].filter(Boolean));
}

/** 끝난 경기의 내 팀을 지금 카드 상태(방금 오른 레벨 포함)로 다시 만든다 */
function rebuildHome(match, data) {
  // 처음 라인업 (v1.3: 교체로 칸 주인이 바뀌었어도 경기 전 라인업 · 벤치 그대로)
  const lineup = { ...(match.teams.home.lineup ?? {}) };
  if (!match.teams.home.lineup) for (const [slot, member] of Object.entries(match.teams.home.roster)) lineup[slot] = member.card.cardId;
  return buildMyTeam(lineup, getEffectiveCard, data, data.match, getState().save.coach);
}
