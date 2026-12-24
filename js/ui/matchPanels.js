// =========================================
// matchPanels.js : 경기 화면의 부분들 (스코어보드 · 상황 · 행동 버튼 · 공 가진 선수 · 기록 · 나가기)
// match.js(화면 진행)에서 나눠 왔다. (v1.05)
// =========================================
import { el, withSubjectParticle } from './dom.js';
import { getState, setMatch } from '../core/state.js';
import { getActionOptions } from '../engine/probability.js';
import { getClockSeconds, getPeriodName, formatClock } from '../engine/match.js';
import { getAiProfile } from '../engine/ai.js';
import { createSprite } from './sprite.js';
import { createBreakdown } from './probabilityPanel.js';
import { momentumOf, isClutch, timeoutsLeft, canCallTimeout } from '../engine/flow.js';
import { createMomentumGauge, createConfidenceTag } from './mentalPanel.js';
import { createTraitTags } from './clutchPanel.js';
import { soundOn } from './sound.js';
import { createSkillRow, createSkillTags } from './skillPanel.js';
import { createBenchButton } from './benchPanel.js';
import { createStrategyButton } from './strategyPanel.js';
import { staminaOf, tierOf } from '../engine/stamina.js';

/** 확률과 주사위 값 (주사위가 확률보다 작으면 성공) */
export function diceText(entry) {
  if (entry.prob === undefined) return null;
  return el('span', { className: 'dice num', text: ` ${entry.prob}% · 주사위 ${entry.roll}` });
}

export function optionKey(option) {
  return `${option.id}:${option.target ?? ''}`;
}

// ---------- 스코어보드 ----------
export function createScoreboard(match, rules) {
  const awayProfile = getAiProfile(match.teams.away, rules);
  // 감독 이름 (v1.7)
  const coachName = (side) => rules.coaches?.[match.teams[side].coach]?.nameKo;
  const awayCoach = coachName('away') ? ` · 감독 ${coachName('away')}` : '';
  const awaySub = `원정 · ${rules.ai.styles[awayProfile.style]?.label ?? ''}${awayCoach} · AI 실력 ${Math.round(awayProfile.skill * 100)}%`;
  const homeCoach = coachName('home') ? ` · 감독 ${coachName('home')}` : '';
  const side = (key) => {
    const team = match.teams[key];
    return el('div', { className: `scoreboard__team scoreboard__team--${key}` }, [
      el('span', { className: 'scoreboard__bar', attrs: { style: `background:${team.color}`, 'aria-hidden': 'true' } }),
      el('span', { className: 'scoreboard__names' }, [
        el('span', { className: 'scoreboard__name num', text: team.name }),
        el('span', { className: 'scoreboard__sub', text: key === 'home' ? (getState().matchPractice ? '홈 · 연습 경기 (보상 없음)' : `홈 · 내 팀${homeCoach}`) : awaySub })
      ]),
      el('span', { className: 'scoreboard__score num', text: String(match.score[key]) })
    ]);
  };
  const offenseName = match.teams[match.offense].name;
  // 샷클락 (v1.07): 행동을 할수록 줄어들고, 마지막 행동이면 빨갛게
  const shotClock = rules.shotClockByAction[Math.min(match.actionsUsed, rules.shotClockByAction.length - 1)];
  const lastAction = match.actionsUsed >= rules.maxActions - 1;
  return el('header', { className: `scoreboard${isClutch(match, rules) ? ' scoreboard--clutch' : ''}`, attrs: { 'aria-label': `점수 ${match.score.home} 대 ${match.score.away}` } }, [
    side('home'),
    el('div', { className: 'scoreboard__center' }, [
      el('span', { className: 'scoreboard__period num', text: getPeriodName(match, rules) }),
      el('span', { className: 'scoreboard__clock num', text: formatClock(getClockSeconds(match, rules)) }),
      el('span', { className: 'scoreboard__poss', text: match.finished ? '경기 종료' : `공격 ${offenseName} · 행동 ${match.actionsUsed + 1}/${rules.maxActions}` }),
      match.finished ? null : el('span', { className: `shotclock num${lastAction ? ' shotclock--last' : ''}`, text: String(shotClock), attrs: { title: '샷클락' } }),
      createMomentum(match, rules)
    ].filter(Boolean)),
    side('away')
  ]);
}

/** 흐름 게이지(v1.4) · 런 · 클러치 타임 · 남은 작전 타임 (v1.07) */
function createMomentum(match, rules) {
  // 런(연속 득점)은 게이지 옆에 짧게
  const runs = ['home', 'away'].map((key) => momentumOf(match, rules, key)).filter(Boolean);
  const parts = [createMomentumGauge(match, rules, runs[0] ? `${runs[0].points}-0 런` : '')];
  if (isClutch(match, rules)) parts.push(el('span', { className: 'momentum momentum--clutch', text: '클러치 타임!' }));
  parts.push(el('span', { className: 'timeouts', text: `작전 타임 ${timeoutsLeft(match, rules, 'home')} : ${timeoutsLeft(match, rules, 'away')}` }));
  return el('span', { className: 'scoreboard__flow' }, parts);
}

// ---------- 지금 상황 ----------
export function createSituation(match, view, rules) {
  // 최근 4줄만 (스킬 발동 줄이 늘어도 화면이 넘치지 않게, 전체는 경기 기록에) (v1.1)
  const lines = view.recent.slice(-4).map((entry) => el('li', { className: `situation__line tone--${entry.tone}` }, [
    el('span', { className: 'situation__who', text: entry.side === 'home' ? '내 팀' : '상대' }),
    entry.text,
    diceText(entry),
    entry.aiReason ? el('span', { className: 'ai-reason', text: ` AI 판단: ${entry.aiReason}` }) : null
  ].filter(Boolean)));
  const holder = match.teams.home.roster[match.ball]?.player.nameKo;
  let now;
  if (view.playing) now = view.playingText ?? '결과를 보여 주는 중…';
  else if (match.finished) now = '경기가 끝났어요.';
  else if (match.offense === 'away') now = '상대 공격 차례예요. 아래에서 수비 작전을 고르세요.';
  else {
    const zone = rules?.court.zones[match.spots?.[match.ball]];
    const scheme = match.scheme && match.scheme !== 'basic' ? ` 상대 수비: ${rules.defenseSchemes[match.scheme].label}.` : '';
    now = `${withSubjectParticle(holder)} ${zone ? `${zone.label}에서 ` : ''}공을 잡았어요.${scheme} 무엇을 할까요?`;
  }
  return el('section', { className: `situation${view.playing ? ' situation--playing' : ''}`, attrs: { 'aria-live': 'polite' } }, [
    lines.length ? el('ul', { className: 'situation__lines' }, lines) : null,
    el('div', { className: 'situation__bar' }, [
      el('p', { className: 'situation__now', text: now }),
      createPlaybackControls(view, match, rules)
    ])
  ].filter(Boolean));
}

// 연출 속도 (보통 · 빠르게 · 끄기) 와 건너뛰기 (v1.05)
const SPEED_LABELS = { normal: '연출 보통', fast: '연출 빠르게', off: '연출 끄기' };
const SPEED_ORDER = ['normal', 'fast', 'off'];

function createPlaybackControls(view, match, rules) {
  const speed = getState().save.settings.animSpeed ?? 'normal';
  const speedButton = el('button', { className: 'chip-button situation__speed', text: SPEED_LABELS[speed], attrs: { type: 'button', title: '공이 날아가는 연출 속도를 바꿔요' } });
  speedButton.addEventListener('click', () => view.onSpeed(SPEED_ORDER[(SPEED_ORDER.indexOf(speed) + 1) % SPEED_ORDER.length]));
  const sound = soundOn();
  const soundButton = el('button', { className: 'chip-button situation__sound', text: sound ? '소리 켬' : '소리 끔', attrs: { type: 'button', 'aria-pressed': String(sound), title: '효과음을 켜고 꺼요' } });
  soundButton.addEventListener('click', () => view.onSound(!sound));
  if (!view.playing) {
    const final = getState().match;
    if (final?.finished) return el('div', { className: 'situation__controls' }, [speedButton, soundButton]);
    // 작전 타임 (v1.07): 공격 · 수비가 시작될 때만, 경기당 정해진 횟수
    const left = timeoutsLeft(final, rules, 'home');
    const timeout = el('button', {
      className: 'chip-button situation__timeout',
      text: `작전 타임 (${left})`,
      attrs: { type: 'button', disabled: !canCallTimeout(final, rules, 'home') || Boolean(view.meter), title: '상대 흐름(연속 득점)을 끊어요. 공격 · 수비가 시작될 때만 쓸 수 있어요.' }
    });
    timeout.addEventListener('click', () => view.onTimeout());
    return el('div', { className: 'situation__controls' }, [speedButton, soundButton, timeout, createStrategyButton(final, rules, view), createBenchButton(final, rules, view), createAssistButton(view.onAssist, final.offense === 'away')]);
  }
  const skip = el('button', { className: 'chip-button situation__skip', text: '건너뛰기 ▶▶', attrs: { type: 'button' } });
  skip.addEventListener('click', () => view.onSkip());
  return el('div', { className: 'situation__controls' }, [speedButton, soundButton, skip]);
}

// ---------- 행동 버튼 ----------
export function createActions(match, rules, act, view) {
  const busy = view.playing || Boolean(view.meter);
  const options = getActionOptions(match, rules);
  // 확률 근거 패널: 마우스를 올리거나 키보드로 고른 행동을 보여 준다 (처음엔 첫 번째 슛)
  const firstEnabled = options.find((o) => !o.disabled) ?? options[0];
  const panel = el('div', { className: 'breakdown-slot' }, [createBreakdown(firstEnabled)]);
  const show = (option) => panel.replaceChildren(createBreakdown(option));
  const button = (option) => {
    const sub = option.disabled ? option.reason : describeOption(option, match, rules);
    const b = el('button', {
      className: `action action--${option.kind}${openClass(option, match)}`,
      attrs: {
        type: 'button',
        disabled: option.disabled,
        'data-key': optionKey(option),
        'aria-label': option.disabled ? `${option.label}: ${option.reason}` : `${option.label}, 성공 확률 ${option.prob}퍼센트`
      }
    }, [
      el('span', { className: 'action__name', text: option.kind === 'play' ? option.playLabel : option.label }),
      el('span', { className: 'action__pct num', text: option.disabled ? '—' : `${option.prob}%` }),
      el('span', { className: 'action__sub', text: sub })
    ]);
    b.addEventListener('click', () => act(option));
    b.addEventListener('mouseenter', () => show(option));
    b.addEventListener('focus', () => show(option));
    if (option.kind === 'play') b.title = option.desc;
    return b;
  };
  return el('section', { className: `actions${busy ? ' actions--busy' : ''}`, attrs: { 'aria-label': '행동', ...(busy ? { inert: '' } : {}) } }, [
    el('div', { className: 'actions__row actions__row--main' }, options.filter((o) => o.kind === 'shot' || o.kind === 'drive').map(button)),
    el('div', { className: 'actions__row actions__row--pass' }, options.filter((o) => o.kind === 'pass').map(button)),
    el('div', { className: 'actions__row actions__row--play', attrs: { role: 'group', 'aria-label': '전술' } }, [
      el('span', { className: 'actions__label', text: '전술' }),
      ...options.filter((o) => o.kind === 'play').map(button)
    ]),
    createSkillRow(match, rules, 'offense', view.onSkill), // 액티브 스킬 (v1.1)
    panel
  ].filter(Boolean));
}

function createAssistButton(assist, defense = false) {
  const title = defense ? '수비 작전을 AI가 골라요. 예상 실점이 가장 낮은 작전을 골라요.' : '이번 공격을 AI가 대신해요. 기대 득점이 가장 높은 행동을 골라요.';
  const button = el('button', { className: 'chip-button actions__assist', text: 'AI에게 맡기기', attrs: { type: 'button', title } });
  button.addEventListener('click', assist);
  return button;
}

function describeOption(option, match, rules) {
  if (option.kind === 'shot') return `성공하면 +${option.points}점`;
  if (option.kind === 'drive') return '성공하면 골밑 · 실패하면 턴오버';
  if (option.kind === 'play') {
    const partner = option.target ? match.teams[match.offense].roster[option.target].player.nameKo : null;
    return partner ? `${partner} · ${option.desc}` : option.desc;
  }
  // 패스: 받는 선수가 어디에 있고 얼마나 비어 있는지 (v1.06)
  const zone = rules.court.zones[match.spots?.[option.target]];
  const open = rules.openness.levels[String(match.open?.[option.target] ?? 0)];
  return `${zone ? zone.label : ''} · ${open.label}`;
}

/** 패스 받을 선수가 오픈이면 버튼에 표시 */
function openClass(option, match) {
  if (option.kind !== 'pass') return '';
  const level = match.open?.[option.target] ?? 0;
  return level >= 2 ? ' action--wide' : level === 1 ? ' action--open' : '';
}

// ---------- 공을 가진 선수 ----------
export function createHandlerPanel(match, rules) {
  const team = match.teams.home;
  const member = team.roster[match.ball];
  const box = match.box.home[match.ball];
  // 체력 (v1.3)
  const stamina = staminaOf(match, rules, 'home', member);
  const tier = tierOf(rules, stamina);
  return el('section', { className: 'handler' }, [
    el('div', { className: 'handler__head' }, [
      el('span', { className: 'handler__sprite' }, [createSprite(member.player.look, { px: 2, jersey: team.color, trim: team.trim, label: member.player.nameKo })]),
      el('span', { className: 'handler__names' }, [
        el('b', { className: 'handler__name', text: member.player.nameKo }),
        el('span', { className: 'handler__sub', text: `${match.ball} · ${member.card.season} ${member.card.label}` }),
        createTraitTags(match, rules, 'home', match.ball), // 성격 · 클러치 (v1.5)
        createSkillTags(match, rules, 'home', match.ball) // 스킬 (v1.1)
      ].filter(Boolean))
    ]),
    el('p', { className: 'handler__stats' }, [
      el('span', { className: `handler__stamina st--${tier.tone}`, text: `체력 ${Math.round(stamina)} ${tier.label}`, attrs: { title: '체력이 떨어지면 슛 · 돌파 · 전술 확률이 내려가요. 벤치와 교체하면 회복해요.' } }),
      ' · ',
      createConfidenceTag(match, rules, 'home', member), // 자신감 (v1.4)
      ` · 오늘 ${box.pts}점 · 야투 ${box.fgm}/${box.fga} · 3점 ${box.tpm}/${box.tpa} · 어시스트 ${box.ast}`
    ]),
    el('p', { className: 'handler__soon', text: `경기 시드 #${match.seed} · Legacy는 클러치 타임에만 쓸 수 있어요.` })
  ]);
}

// ---------- 경기 기록 ----------
export function createLog(match) {
  const recent = match.log.slice(-40).reverse();
  return el('section', { className: 'match-log' }, [
    el('h2', { className: 'match-log__title', text: '경기 기록' }),
    el('ol', { className: 'match-log__list' }, recent.map((entry) => el('li', { className: `match-log__item tone--${entry.tone} side--${entry.side}` }, [
      el('span', { className: 'match-log__time num', text: `${entry.period} ${entry.clock}` }),
      el('span', {}, [entry.text, diceText(entry)].filter(Boolean))
    ])))
  ]);
}

// ---------- 나가기 ----------
export function createLeave(view, redraw, goTo) {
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
    view.onLeave?.();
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
