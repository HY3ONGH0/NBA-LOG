// =========================================
// match.js (ui) : 경기 화면 진행 (v0.7, 애니메이션 재생 v1.05, 수비 턴 · 슛 미터 v1.07)
// 계산은 엔진이 바로 끝내고, 화면은 행동 하나하나를 차례대로 애니메이션으로 보여 준다.
//  1) 내 공격: 행동을 고르면 (슛은 타이밍 미터를 거쳐) 결과 계산
//  2) 상대 공격: 먼저 내가 수비 작전을 고르고 → 상대 AI가 공격
//  3) 그동안 생긴 행동들을 '단계'로 모아서 코트 위에서 순서대로 재생 (state에는 최종 결과가 바로 저장됨)
// =========================================
import { el } from './dom.js';
import { getState, setMatch, setSetting } from '../core/state.js';
import { takeAction } from '../engine/match.js';
import { playAiPossessionSteps, prepareAiTurn, chooseAiDefense } from '../engine/ai.js';
import { chooseAiSubs } from '../engine/bench.js';
import { createBenchDialog } from './benchPanel.js';
import { createStrategyDialog } from './strategyPanel.js';
import { createCourt } from './court.js';
import { createMatchResult } from './matchResult.js';
import { createAnimator } from './courtAnimation.js';
import { createShotMeter } from './shotMeter.js';
import { createDefensePanel } from './defensePanel.js';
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
    meter: null,         // 슛 타이밍 미터를 보여 주는 중이면 { option }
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
    onSound: (on) => {
      setSetting('sound', on);
      if (!view.playing) redraw(view.shown);
      else root.querySelector('.situation__sound').textContent = on ? '소리 켬' : '소리 끔';
    },
    onLeave: () => view.animator?.skip(),
    onAssist: () => assist(),
    onTimeout: () => timeout(),
    onSkill: (option) => useSkill(option),
    // 벤치 · 교체 (v1.3)
    benchOpen: false,
    benchPick: null,
    onBench: (open) => {
      view.benchOpen = open;
      if (!open) view.benchPick = null;
      if (!view.playing) redraw(view.shown);
    },
    onSub: (slot, index) => substitute(slot, index),
    // 팀 공격 전략 (v1.6)
    strategyOpen: false,
    onStrategy: (open) => {
      view.strategyOpen = open;
      if (!view.playing) redraw(view.shown);
    },
    onPickStrategy: (id) => pickStrategy(id),
    onAutoSub: (on) => setSetting('autoSub', on),
    shown: null          // 지금 화면에 그려진 경기 상태 (재생 중에는 중간 상태)
  };

  if (!getState().match) {
    const button = el('button', { className: 'menu-button', text: '상대 고르러 가기', attrs: { type: 'button' } });
    button.addEventListener('click', () => goTo('matchSelect'));
    root.append(el('div', { className: 'load-error' }, [el('h1', { text: '진행 중인 경기가 없어요' }), button]));
    return root;
  }

  /**
   * 내가 고를 차례가 올 때까지 진행한다.
   * - 내 공격 시작: 상대 AI가 작전 타임 · 수비 작전을 정하고 멈춤 (내가 행동을 고를 차례)
   * - 상대 공격: 내가 수비 작전을 아직 안 골랐으면 멈춤, 골랐으면 상대 AI가 공격
   */
  function advance(match) {
    const steps = [];
    let current = match;
    // 자동 교체 (v1.3, 설정에서 끄지 않았으면): 내 팀도 AI가 지친 선수를 바꿔 준다
    const subSides = getState().save.settings.autoSub !== false ? ['home', 'away'] : ['away'];
    while (!current.finished) {
      if (current.offense === 'home') {
        const prepared = prepareAiTurn(current, rules, ['away'], subSides);
        steps.push(...prepared.steps);
        current = prepared.match;
        break;
      }
      if (!current.scheme) {
        // 상대 공격 시작: 내가 수비 작전을 고르기 전에 내 팀 자동 교체
        if (subSides.includes('home') && current.actionsUsed === 0) {
          for (const choice of chooseAiSubs(current, rules, 'home')) {
            const before = current;
            current = takeAction(current, choice, rules);
            steps.push({ before, after: current, entries: current.log.slice(before.log.length) });
          }
        }
        break;
      }
      const result = playAiPossessionSteps(current, rules, undefined, ['away'], subSides);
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

  /** 한 가지를 고른 뒤 (행동 · 수비 작전 · 작전 타임) 내 차례가 다시 올 때까지 진행하고 재생 */
  function proceed(before, choice) {
    const after = takeAction(before, choice, rules);
    const mine = { before, after, entries: after.log.slice(before.log.length) };
    const rest = advance(after);
    commitAndPlay(before, [mine, ...rest.steps], rest.match);
  }

  function act(option) {
    if (view.playing || view.meter) return;
    view.focusKey = optionKey(option);
    const meterOn = getState().save.settings.shotMeter !== false;
    if (option.kind === 'shot' && meterOn) {
      view.meter = { option };
      redraw(getState().match);
      root.querySelector('.shot-meter')?.focus();
      return;
    }
    proceed(getState().match, { id: option.id, target: option.target });
  }

  /** 슛 미터가 끝나면 그 타이밍으로 슛 */
  function shoot(option, timing) {
    view.meter = null;
    proceed(getState().match, { id: option.id, target: option.target, timing });
  }

  function defend(schemeId) {
    if (view.playing) return;
    view.focusKey = null;
    proceed(getState().match, { id: 'defense', target: schemeId });
  }

  function timeout() {
    if (view.playing || view.meter) return;
    proceed(getState().match, { id: 'timeout', target: 'home' });
  }

  /** 액티브 스킬 (v1.1): 주사위 없이 바로 켜지고, 내 차례는 그대로 이어진다 */
  function useSkill(option) {
    if (view.playing || view.meter || !option.usable) return;
    view.focusKey = null;
    proceed(getState().match, { id: 'skill', target: option.skill.skillId, side: 'home', slot: option.slot });
  }

  /** 교체 (v1.3): 주사위 없이 바로, 내 차례는 그대로 이어진다 */
  function substitute(slot, index) {
    if (view.playing || !slot) return;
    view.benchPick = null;
    proceed(getState().match, { id: 'sub', side: 'home', target: slot, bench: index });
  }

  /** 전략 변경 (v1.6): 주사위 없이 바로, 내 차례는 그대로 이어진다 */
  function pickStrategy(id) {
    if (view.playing) return;
    view.strategyOpen = false;
    proceed(getState().match, { id: 'strategy', target: id, side: 'home' });
  }

  // 내 공격 · 내 수비를 AI에게 맡기기 (v0.9, 수비 v1.07)
  function assist() {
    if (view.playing || view.meter) return;
    view.focusKey = null;
    const before = getState().match;
    if (before.offense === 'away') {
      defend(chooseAiDefense(before, rules, { skill: rules.ai.assistSkill }));
      return;
    }
    const subSides = getState().save.settings.autoSub !== false ? ['home', 'away'] : ['away'];
    const mine = playAiPossessionSteps(before, rules, { style: 'balanced', skill: rules.ai.assistSkill }, ['away'], subSides);
    const rest = advance(mine.match);
    commitAndPlay(before, [...mine.steps, ...rest.steps], rest.match);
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

  /** 아래쪽 조작 칸: 내 공격이면 행동 버튼 (슛 미터 중이면 미터), 상대 공격이면 수비 작전 */
  function createControls(final) {
    if (final.finished && !view.playing) return null;
    if (final.offense === 'away' && !final.finished) return createDefensePanel(final, rules, defend, view);
    return createActions(final, rules, act, view);
  }

  /** shownMatch: 화면에 그릴 경기 상태 (재생 중에는 중간 상태, 끝나면 최종 상태) */
  function redraw(shownMatch = getState().match) {
    view.shown = shownMatch;
    const match = shownMatch;
    const final = getState().match;
    const meter = view.meter && !view.playing
      ? createShotMeter({ option: view.meter.option, handler: final.teams.home.roster[final.ball], rules, onDone: (grade) => shoot(view.meter.option, grade) })
      : null;
    root.replaceChildren(
      createScoreboard(match, rules),
      el('div', { className: 'match__body' }, [
        el('div', { className: 'match__main' }, [
          el('div', { className: 'court-wrap' }, [createCourt(match, rules), meter].filter(Boolean)),
          createSituation(match, view, rules),
          createControls(final)
        ].filter(Boolean)),
        el('aside', { className: 'match__side' }, [
          // 재생 중 상대 공격 장면에서는 내 팀 선수 칸을 마지막 상태로 둔다
          createHandlerPanel(match.offense === 'home' ? match : final, rules),
          createLog(match),
          createLeave(view, () => redraw(view.shown), goTo)
        ])
      ])
    );
    if (view.benchOpen && !final.finished && !view.playing) {
      root.append(createBenchDialog(final, rules, view));
      root.querySelector('.bench-dialog .sub-row:not(:disabled)')?.focus();
    }
    if (view.strategyOpen && !final.finished && !view.playing) {
      root.append(createStrategyDialog(final, rules, view));
      root.querySelector('.strategy-dialog .strategy-row:not(:disabled)')?.focus();
    }
    if (final.finished && !view.playing) {
      root.append(createMatchResult(final, data, { goTo }));
    } else if (view.focusKey && !view.playing && !view.meter) {
      root.querySelector(`[data-key="${view.focusKey}"]:not(:disabled)`)?.focus();
    }
  }

  // 들어왔을 때: 상대 AI가 정할 것이 있으면 먼저 진행 (예: 내 공격 전 상대 수비 작전)
  // (화면이 페이지에 붙은 뒤에 재생해야 하므로 다음 차례로 미룬다)
  const start = getState().match;
  const first = advance(start);
  redraw(start);
  if (first.steps.length) {
    setMatch(first.match);
    setTimeout(() => play(start, first.steps), 0);
  }
  return root;
}
