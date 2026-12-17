// =========================================
// match.js (ui) : 경기 화면 진행 (v0.7, 애니메이션 재생 v1.05)
// 계산은 엔진이 바로 끝내고, 화면은 행동 하나하나를 차례대로 애니메이션으로 보여 준다.
//  1) 내가 행동을 고르면 → 결과 계산 → 상대 공격까지 계산 (state에는 최종 결과가 바로 저장됨)
//  2) 그동안 생긴 행동들을 '단계'로 모아서 코트 위에서 순서대로 재생
//  3) 재생이 끝나면 다음 행동 버튼이 다시 열린다
// =========================================
import { el } from './dom.js';
import { getState, setMatch, setSetting } from '../core/state.js';
import { takeAction } from '../engine/match.js';
import { playAiPossessionSteps } from '../engine/ai.js';
import { createCourt } from './court.js';
import { createMatchResult } from './matchResult.js';
import { createAnimator } from './courtAnimation.js';
import {
  createScoreboard, createSituation, createActions, createHandlerPanel, createLog, createLeave, optionKey
} from './matchPanels.js';

/**
 * @param {{ goTo: (screen: string) => void }} ctx
 */
export function renderMatch({ goTo }) {
  const root = el('main', { className: 'match' });
  const { data } = getState();
  const rules = data.match;
  const view = {
    recent: [],          // 마지막 내 행동 ~ 상대 공격까지 생긴 기록 (상황 칸에 보여 줌)
    playing: false,      // 애니메이션 재생 중이면 행동 버튼을 잠근다
    playingText: null,
    animator: null,
    confirmingLeave: false,
    focusKey: null,
    onSkip: () => view.animator?.skip(),
    onSpeed: (speed) => {
      setSetting('animSpeed', speed);
      if (speed === 'off') view.animator?.skip();
      // 재생 중에는 코트를 다시 그리지 않고 (연출이 끊기지 않게) 버튼 글자만 바꾼다. 새 속도는 다음 재생부터.
      if (view.playing) root.querySelector('.situation__speed').textContent = { normal: '연출 보통', fast: '연출 빠르게', off: '연출 끄기' }[speed];
      else redraw(view.shown);
    },
    onLeave: () => view.animator?.skip(),
    onAssist: () => assist(),
    shown: null          // 지금 화면에 그려진 경기 상태 (재생 중에는 중간 상태)
  };

  if (!getState().match) {
    const button = el('button', { className: 'menu-button', text: '상대 고르러 가기', attrs: { type: 'button' } });
    button.addEventListener('click', () => goTo('matchSelect'));
    root.append(el('div', { className: 'load-error' }, [el('h1', { text: '진행 중인 경기가 없어요' }), button]));
    return root;
  }

  /** 상대 공격 차례가 끝날 때까지 AI로 진행하고 단계들을 모은다 */
  function collectOpponentSteps(match) {
    const steps = [];
    let current = match;
    while (!current.finished && current.offense === 'away') {
      const result = playAiPossessionSteps(current, rules);
      steps.push(...result.steps);
      current = result.match;
    }
    return { match: current, steps };
  }

  /** 단계 목록을 받아 최종 결과를 저장하고 재생한다 */
  function commitAndPlay(startMatch, steps, finalMatch) {
    setMatch(finalMatch);
    view.recent = [];
    play(startMatch, steps);
  }

  function act(option) {
    if (view.playing) return;
    view.focusKey = optionKey(option);
    const before = getState().match;
    const after = takeAction(before, { id: option.id, target: option.target }, rules);
    const mine = { before, after, entries: after.log.slice(before.log.length) };
    const opponent = collectOpponentSteps(after);
    commitAndPlay(before, [mine, ...opponent.steps], opponent.match);
  }

  // 내 공격을 AI에게 맡기기 (v0.9): 같은 AI가 실력 높게, 고르게 공격
  function assist() {
    if (view.playing) return;
    view.focusKey = null;
    const before = getState().match;
    const mine = playAiPossessionSteps(before, rules, { style: 'balanced', skill: rules.ai.assistSkill });
    const opponent = collectOpponentSteps(mine.match);
    commitAndPlay(before, [...mine.steps, ...opponent.steps], opponent.match);
  }

  async function play(startMatch, steps) {
    const speed = getState().save.settings.animSpeed ?? 'normal';
    const animator = createAnimator({ speed });
    view.animator = animator;
    view.playing = true;
    redraw(startMatch);
    for (const step of steps) {
      if (!root.isConnected) return;
      if (!animator.skipping) {
        view.playingText = step.before.offense === 'home' ? '내 팀 공격 결과…' : '상대 팀 공격 중…';
        redraw(step.before);
        await animator.play(root.querySelector('.court'), step.entries, { before: step.before, after: step.after, rules });
      }
      view.recent.push(...step.entries);
    }
    if (!root.isConnected) return;
    view.playing = false;
    view.playingText = null;
    view.animator = null;
    redraw(getState().match);
  }

  /** shownMatch: 화면에 그릴 경기 상태 (재생 중에는 중간 상태, 끝나면 최종 상태) */
  function redraw(shownMatch = getState().match) {
    view.shown = shownMatch;
    const match = shownMatch;
    const final = getState().match;
    root.replaceChildren(
      createScoreboard(match, rules),
      el('div', { className: 'match__body' }, [
        el('div', { className: 'match__main' }, [
          el('div', { className: 'court-wrap' }, [createCourt(match, rules)]),
          createSituation(match, view, rules),
          final.finished && !view.playing ? null : createActions(final, rules, act, view)
        ].filter(Boolean)),
        el('aside', { className: 'match__side' }, [
          // 재생 중 상대 공격 장면에서는 내 팀 선수 칸을 마지막 상태로 둔다
          createHandlerPanel(match.offense === 'home' ? match : final),
          createLog(match),
          createLeave(view, () => redraw(view.shown), goTo)
        ])
      ])
    );
    if (final.finished && !view.playing) {
      root.append(createMatchResult(final, data, { goTo }));
    } else if (view.focusKey && !view.playing) {
      root.querySelector(`[data-key="${view.focusKey}"]:not(:disabled)`)?.focus();
    }
  }

  // 들어왔는데 상대 공격 차례면 (예: 상대가 먼저 공격하는 쿼터) 상대 공격부터 재생
  const start = getState().match;
  if (!start.finished && start.offense === 'away') {
    const opponent = collectOpponentSteps(start);
    commitAndPlay(start, opponent.steps, opponent.match);
  } else {
    redraw(start);
  }
  return root;
}
