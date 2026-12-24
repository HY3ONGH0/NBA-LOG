// =========================================
// strategyPanel.js : 경기 중 팀 공격 전략 버튼 · 고르기 창 (v1.6)
// 전략은 공격 · 수비가 시작될 때(첫 행동 전)만 바꿀 수 있고, 바꿀 기회는 쿼터마다 · 작전 타임마다 생긴다.
// =========================================
import { el } from './dom.js';
import { strategyList, strategyOf, strategyIdOf, strategyChangesLeft, canChangeStrategy } from '../engine/strategy.js';

/** 전략 버튼 (상황 칸) */
export function createStrategyButton(match, rules, view) {
  const current = strategyOf(match, rules, 'home');
  const left = strategyChangesLeft(match, 'home');
  const button = el('button', {
    className: 'chip-button situation__strategy',
    text: `전략: ${current?.short ?? '균형'} (${left})`,
    attrs: {
      type: 'button',
      disabled: Boolean(view.meter),
      title: `팀 공격 전략을 바꿔요. 바꿀 기회 ${left}번 (쿼터마다 · 작전 타임마다 +1)`
    }
  });
  button.addEventListener('click', () => view.onStrategy(true));
  return button;
}

/** 전략 효과를 짧은 줄로 */
function modLines(strategy) {
  const lines = [];
  if (strategy.fastBreakChance) lines.push(`속공 확률 +${strategy.fastBreakChance}% · 속공 슛 +${strategy.fastBreakBonus}%`);
  if (strategy.drainScale && strategy.drainScale !== 1) lines.push(`체력 소모 x${strategy.drainScale}`);
  return lines;
}

/**
 * 전략 고르기 창
 * @param {{ onPickStrategy:(id:string)=>void, onStrategy:(open:boolean)=>void, playing:boolean }} view
 */
export function createStrategyDialog(match, rules, view) {
  const can = canChangeStrategy(match, rules, 'home') && !view.playing;
  const currentId = strategyIdOf(match, 'home');
  const left = strategyChangesLeft(match, 'home');
  const opponent = strategyOf(match, rules, 'away');
  const rows = Object.entries(strategyList(rules)).map(([id, strategy]) => {
    const isCurrent = id === currentId;
    const button = el('button', {
      className: `strategy-row${isCurrent ? ' is-current' : ''}`,
      attrs: { type: 'button', 'aria-pressed': String(isCurrent), disabled: !can || isCurrent, 'data-strategy': id }
    }, [
      el('span', { className: 'strategy-row__name' }, [strategy.label, isCurrent ? el('span', { className: 'strategy-row__now', text: '지금' }) : null].filter(Boolean)),
      el('span', { className: 'strategy-row__desc', text: strategy.desc }),
      ...modLines(strategy).map((line) => el('span', { className: 'strategy-row__extra', text: line }))
    ]);
    button.addEventListener('click', () => view.onPickStrategy(id));
    return el('li', {}, [button]);
  });

  const hint = !left
    ? '바꿀 기회가 없어요. 다음 쿼터나 작전 타임에 다시 생겨요.'
    : !can ? '지금은 바꿀 수 없어요. 공격 · 수비가 시작될 때(첫 행동 전)만 바꿀 수 있어요.'
      : `바꿀 기회 ${left}번 · 쿼터마다 · 작전 타임마다 +1 (최대 ${rules.strategies.changes.max})`;
  const close = el('button', { className: 'chip-button', text: '닫기', attrs: { type: 'button' } });
  close.addEventListener('click', () => view.onStrategy(false));
  const dialog = el('div', { className: 'bench-dialog strategy-dialog', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': '팀 전략' } }, [
    el('div', { className: 'bench-dialog__box' }, [
      el('div', { className: 'bench-dialog__head' }, [
        el('h2', { className: 'bench-dialog__title', text: '팀 공격 전략' }),
        el('p', { className: 'bench-dialog__hint', text: hint })
      ]),
      el('ul', { className: 'strategy-list' }, rows),
      el('div', { className: 'bench-dialog__foot' }, [
        el('span', { className: 'strategy-dialog__opp', text: `상대 전략: ${opponent?.label ?? '균형'}${opponent?.desc ? ` — ${opponent.desc}` : ''}` }),
        close
      ])
    ])
  ]);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) view.onStrategy(false);
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') view.onStrategy(false);
  });
  return dialog;
}
