// =========================================
// match.js (ui) : 경기 화면 (v0.7)
// 내 팀 공격: 행동 버튼을 눌러 진행 / 상대 공격: 자동으로 진행되고 결과만 보여 준다.
// =========================================
import { el, withSubjectParticle } from './dom.js';
import { getState, setMatch } from '../core/state.js';
import { getActionOptions } from '../engine/probability.js';
import { takeAction, getClockSeconds, getPeriodName, formatClock } from '../engine/match.js';
import { playAiPossession, getAiProfile } from '../engine/ai.js';
import { createCourt } from './court.js';
import { createSprite } from './sprite.js';
import { createMatchResult } from './matchResult.js';
import { createBreakdown } from './probabilityPanel.js';

/**
 * @param {{ goTo: (screen: string) => void }} ctx
 */
export function renderMatch({ goTo }) {
  const root = el('main', { className: 'match' });
  const view = { opponentLog: [], confirmingLeave: false, focusKey: null };
  const { data } = getState();
  const rules = data.match;

  if (!getState().match) {
    const button = el('button', { className: 'menu-button', text: '상대 고르러 가기', attrs: { type: 'button' } });
    button.addEventListener('click', () => goTo('matchSelect'));
    root.append(el('div', { className: 'load-error' }, [el('h1', { text: '진행 중인 경기가 없어요' }), button]));
    return root;
  }

  // 상대 공격 차례면 자동으로 진행하고, 그동안 생긴 기록을 모아 둔다
  function runOpponent() {
    let match = getState().match;
    const before = match.log.length;
    while (!match.finished && match.offense === 'away') match = playAiPossession(match, rules);
    setMatch(match);
    view.opponentLog = match.log.slice(before);
  }

  function act(option) {
    view.focusKey = optionKey(option);
    const before = getState().match.log.length;
    setMatch(takeAction(getState().match, { id: option.id, target: option.target }, rules));
    const mine = getState().match.log.slice(before);
    runOpponent();
    view.opponentLog = [...mine, ...view.opponentLog];
    redraw();
  }

  // 내 공격을 AI에게 맡기기 (v0.9): 같은 AI가 실력 높게, 고르게 공격
  function assist() {
    view.focusKey = null;
    const before = getState().match.log.length;
    setMatch(playAiPossession(getState().match, rules, { style: 'balanced', skill: rules.ai.assistSkill }));
    const mine = getState().match.log.slice(before);
    runOpponent();
    view.opponentLog = [...mine, ...view.opponentLog];
    redraw();
  }

  function redraw() {
    const match = getState().match;
    root.replaceChildren(
      createScoreboard(match, rules),
      el('div', { className: 'match__body' }, [
        el('div', { className: 'match__main' }, [
          createCourt(match),
          createSituation(match, view),
          match.finished ? null : createActions(match, rules, act, view, assist)
        ].filter(Boolean)),
        el('aside', { className: 'match__side' }, [
          createHandlerPanel(match),
          createLog(match),
          createLeave(view, redraw, goTo)
        ])
      ])
    );
    if (match.finished) {
      root.append(createMatchResult(match, data, { goTo }));
    } else if (view.focusKey) {
      root.querySelector(`[data-key="${view.focusKey}"]:not(:disabled)`)?.focus();
    }
  }

  runOpponent();
  view.opponentLog = [];
  redraw();
  return root;
}

/** 확률과 주사위 값 (주사위가 확률보다 작으면 성공) */
function diceText(entry) {
  if (entry.prob === undefined) return null;
  return el('span', { className: 'dice pixel', text: ` ${entry.prob}% · 주사위 ${entry.roll}` });
}

function optionKey(option) {
  return `${option.id}:${option.target ?? ''}`;
}

// ---------- 스코어보드 ----------
function createScoreboard(match, rules) {
  const awayProfile = getAiProfile(match.teams.away, rules);
  const awaySub = `원정 · ${rules.ai.styles[awayProfile.style]?.label ?? ''} · AI 실력 ${Math.round(awayProfile.skill * 100)}%`;
  const side = (key) => {
    const team = match.teams[key];
    return el('div', { className: `scoreboard__team scoreboard__team--${key}` }, [
      el('span', { className: 'scoreboard__bar', attrs: { style: `background:${team.color}`, 'aria-hidden': 'true' } }),
      el('span', { className: 'scoreboard__names' }, [
        el('span', { className: 'scoreboard__name pixel', text: team.name }),
        el('span', { className: 'scoreboard__sub', text: key === 'home' ? (getState().matchPractice ? '홈 · 연습 경기 (보상 없음)' : '홈 · 내 팀') : awaySub })
      ]),
      el('span', { className: 'scoreboard__score pixel', text: String(match.score[key]) })
    ]);
  };
  const offenseName = match.teams[match.offense].name;
  return el('header', { className: 'scoreboard', attrs: { 'aria-label': `점수 ${match.score.home} 대 ${match.score.away}` } }, [
    side('home'),
    el('div', { className: 'scoreboard__center' }, [
      el('span', { className: 'scoreboard__period pixel', text: getPeriodName(match, rules) }),
      el('span', { className: 'scoreboard__clock pixel', text: formatClock(getClockSeconds(match, rules)) }),
      el('span', { className: 'scoreboard__poss', text: match.finished ? '경기 종료' : `공격 ${offenseName} · 행동 ${match.actionsUsed + 1}/${rules.maxActions}` })
    ]),
    side('away')
  ]);
}

// ---------- 지금 상황 ----------
function createSituation(match, view) {
  const lines = view.opponentLog.map((entry) => el('li', { className: `situation__line tone--${entry.tone}` }, [
    el('span', { className: 'situation__who', text: entry.side === 'home' ? '내 팀' : '상대' }),
    entry.text,
    diceText(entry),
    entry.aiReason ? el('span', { className: 'ai-reason', text: ` AI 판단: ${entry.aiReason}` }) : null
  ].filter(Boolean)));
  const holder = match.teams.home.roster[match.ball]?.player.nameKo;
  const now = match.finished
    ? '경기가 끝났어요.'
    : `${withSubjectParticle(holder)} ${match.inPaint ? '골밑에서' : ''} 공을 잡았어요. 무엇을 할까요?`.replace('  ', ' ');
  return el('section', { className: 'situation', attrs: { 'aria-live': 'polite' } }, [
    lines.length ? el('ul', { className: 'situation__lines' }, lines) : null,
    el('p', { className: 'situation__now', text: now })
  ].filter(Boolean));
}

// ---------- 행동 버튼 ----------
function createActions(match, rules, act, view, assist) {
  const options = getActionOptions(match, rules);
  // 확률 근거 패널: 마우스를 올리거나 키보드로 고른 행동을 보여 준다 (처음엔 첫 번째 슛)
  const firstEnabled = options.find((o) => !o.disabled) ?? options[0];
  const panel = el('div', { className: 'breakdown-slot' }, [createBreakdown(firstEnabled)]);
  const show = (option) => panel.replaceChildren(createBreakdown(option));
  const button = (option) => {
    const sub = option.disabled ? option.reason : describeOption(option);
    const b = el('button', {
      className: `action action--${option.kind}`,
      attrs: {
        type: 'button',
        disabled: option.disabled,
        'data-key': optionKey(option),
        'aria-label': option.disabled ? `${option.label}: ${option.reason}` : `${option.label}, 성공 확률 ${option.prob}퍼센트`
      }
    }, [
      el('span', { className: 'action__name', text: option.label }),
      el('span', { className: 'action__pct pixel', text: option.disabled ? '—' : `${option.prob}%` }),
      el('span', { className: 'action__sub', text: sub })
    ]);
    b.addEventListener('click', () => act(option));
    b.addEventListener('mouseenter', () => show(option));
    b.addEventListener('focus', () => show(option));
    return b;
  };
  return el('section', { className: 'actions', attrs: { 'aria-label': '행동' } }, [
    el('div', { className: 'actions__row actions__row--main' }, options.filter((o) => o.kind !== 'pass').map(button)),
    el('div', { className: 'actions__row actions__row--pass' }, options.filter((o) => o.kind === 'pass').map(button)),
    panel,
    createAssistButton(assist)
  ]);
}

function createAssistButton(assist) {
  const button = el('button', { className: 'chip-button actions__assist', text: '이번 공격 AI에게 맡기기', attrs: { type: 'button', title: '기대 득점이 가장 높은 행동을 AI가 골라요' } });
  button.addEventListener('click', assist);
  return button;
}

function describeOption(option) {
  if (option.kind === 'shot') return `성공하면 +${option.points}점`;
  if (option.kind === 'drive') return '성공하면 골밑 · 실패하면 턴오버';
  return '실패하면 턴오버';
}

// ---------- 공을 가진 선수 ----------
function createHandlerPanel(match) {
  const team = match.teams.home;
  const member = team.roster[match.ball];
  const box = match.box.home[match.ball];
  return el('section', { className: 'handler' }, [
    el('div', { className: 'handler__head' }, [
      el('span', { className: 'handler__sprite' }, [createSprite(member.player.look, { px: 2, jersey: team.color, trim: team.trim, label: member.player.nameKo })]),
      el('span', { className: 'handler__names' }, [
        el('b', { className: 'handler__name', text: member.player.nameKo }),
        el('span', { className: 'handler__sub', text: `${match.ball} · ${member.card.season} ${member.card.label}` })
      ])
    ]),
    el('p', { className: 'handler__stats', text: `오늘 ${box.pts}점 · 야투 ${box.fgm}/${box.fga} · 3점 ${box.tpm}/${box.tpa} · 어시스트 ${box.ast}` }),
    el('p', { className: 'handler__soon', text: `경기 시드 #${match.seed} · 체력 · Confidence · Clutch는 v1.3~v1.5에서 추가돼요.` })
  ]);
}

// ---------- 경기 기록 ----------
function createLog(match) {
  const recent = match.log.slice(-40).reverse();
  return el('section', { className: 'match-log' }, [
    el('h2', { className: 'match-log__title', text: '경기 기록' }),
    el('ol', { className: 'match-log__list' }, recent.map((entry) => el('li', { className: `match-log__item tone--${entry.tone} side--${entry.side}` }, [
      el('span', { className: 'match-log__time pixel', text: `${entry.period} ${entry.clock}` }),
      el('span', {}, [entry.text, diceText(entry)].filter(Boolean))
    ])))
  ]);
}

// ---------- 나가기 ----------
function createLeave(view, redraw, goTo) {
  if (!view.confirmingLeave) {
    const button = el('button', { className: 'chip-button', text: '경기 그만두기', attrs: { type: 'button' } });
    button.addEventListener('click', () => {
      view.confirmingLeave = true;
      redraw();
    });
    return button;
  }
  const yes = el('button', { className: 'danger-button danger-button--confirm', text: '그만두기 (기록 · 보상 없음)', attrs: { type: 'button' } });
  const no = el('button', { className: 'chip-button', text: '계속하기', attrs: { type: 'button' } });
  yes.addEventListener('click', () => {
    setMatch(null);
    goTo('matchSelect');
  });
  no.addEventListener('click', () => {
    view.confirmingLeave = false;
    redraw();
  });
  return el('div', { className: 'leave-confirm', attrs: { role: 'alertdialog', 'aria-label': '경기 그만두기 확인' } }, [
    el('p', { text: '경기를 그만둘까요?' }),
    el('div', { className: 'settings__buttons' }, [yes, no])
  ]);
}
