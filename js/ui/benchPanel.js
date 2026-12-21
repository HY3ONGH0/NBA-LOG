// =========================================
// benchPanel.js : 경기 중 벤치 · 교체 창 (v1.3)
// 왼쪽에서 코트 위 선수를 고르고 → 오른쪽 벤치 선수를 누르면 교체.
// 교체는 공격 · 수비가 시작될 때(행동 전)만 할 수 있다. 자동 교체를 켜면 AI가 지친 선수를 바꿔 준다.
// =========================================
import { el } from './dom.js';
import { getState } from '../core/state.js';
import { staminaOf, tierOf } from '../engine/stamina.js';
import { canSubstitute, fitOf } from '../engine/bench.js';

const FIT_TEXT = { main: '주 포지션', sub: '부 포지션 -3', other: '그 외 포지션 -10' };

/** 체력 막대 */
export function createStaminaBar(value, rules) {
  const tier = tierOf(rules, value);
  return el('span', { className: `st-bar st--${tier.tone}` }, [
    el('span', { className: 'num', text: `${Math.round(value)} · ${tier.label}` }),
    el('span', { className: 'st-bar__track' }, [el('span', { className: 'st-bar__fill', attrs: { style: `width:${Math.round(value)}%` } })])
  ]);
}

/** 내 팀 코트 위에 많이 지친 선수가 있나 (교체 버튼 강조용) */
export function hasTired(match, rules) {
  const limit = rules.stamina?.ai?.subOutBelow ?? 0;
  return Object.values(match.teams.home.roster).some((member) => staminaOf(match, rules, 'home', member) < limit);
}

/** 교체 버튼 (상황 칸) */
export function createBenchButton(match, rules, view) {
  const bench = match.teams.home.bench ?? [];
  const tired = hasTired(match, rules);
  const button = el('button', {
    className: `chip-button situation__bench${tired ? ' has-tired st--tired' : ''}`,
    text: `벤치 · 교체 (${bench.length})`,
    attrs: {
      type: 'button',
      disabled: !bench.length || Boolean(view.meter),
      title: bench.length ? `선수 체력을 보고 교체해요. 공격 · 수비가 시작될 때만 바꿀 수 있어요.${tired ? ' 지친 선수가 있어요!' : ''}` : '팀 편성에서 벤치(B1~B3)에 선수를 넣으면 교체할 수 있어요.'
    }
  });
  button.addEventListener('click', () => view.onBench(true));
  return button;
}

/**
 * 벤치 · 교체 창
 * @param {{ benchPick: string|null, onSub: (slot:string, index:number) => void, onBench: (open:boolean) => void, onAutoSub: (on:boolean) => void }} view
 */
export function createBenchDialog(match, rules, view) {
  const team = match.teams.home;
  const can = canSubstitute(match, 'home') && !view.playing;
  const picked = view.benchPick && team.roster[view.benchPick] ? view.benchPick : null;

  const courtRows = Object.entries(team.roster).map(([slot, member]) => {
    const button = el('button', {
      className: `sub-row${picked === slot ? ' is-selected' : ''}`,
      attrs: { type: 'button', 'aria-pressed': String(picked === slot), disabled: !can }
    }, [
      el('span', { className: 'sub-row__pos num', text: slot }),
      el('span', { className: 'sub-row__name' }, [member.player.nameKo, el('span', { className: 'sub-row__note', text: `${member.card.season} ${member.card.label}` })]),
      createStaminaBar(staminaOf(match, rules, 'home', member), rules)
    ]);
    button.addEventListener('click', () => {
      view.benchPick = slot;
      view.onBench(true);
    });
    return el('li', {}, [button]);
  });

  const benchRows = (team.bench ?? []).map((member, index) => {
    const fit = picked ? fitOf(member.player, picked) : null;
    const button = el('button', {
      className: 'sub-row',
      attrs: { type: 'button', disabled: !can || !picked, title: picked ? `${picked} 칸에 넣기` : '먼저 왼쪽에서 나갈 선수를 고르세요' }
    }, [
      el('span', { className: 'sub-row__pos num', text: member.player.positions.main }),
      el('span', { className: 'sub-row__name' }, [member.player.nameKo, el('span', { className: 'sub-row__note', text: fit ? `${picked} 칸: ${FIT_TEXT[fit]}` : `${member.card.season} ${member.card.label}` })]),
      createStaminaBar(staminaOf(match, rules, 'home', member), rules)
    ]);
    button.addEventListener('click', () => view.onSub(picked, index));
    return el('li', {}, [button]);
  });

  const auto = getState().save.settings.autoSub !== false;
  const autoBox = el('input', { attrs: { type: 'checkbox', ...(auto ? { checked: '' } : {}) } });
  autoBox.addEventListener('change', () => view.onAutoSub(autoBox.checked));
  const close = el('button', { className: 'chip-button', text: '닫기', attrs: { type: 'button' } });
  close.addEventListener('click', () => view.onBench(false));

  const hint = !can
    ? '지금은 교체할 수 없어요. 공격 · 수비가 시작될 때(첫 행동 전)만 바꿀 수 있어요.'
    : picked ? `${picked} ${team.roster[picked].player.nameKo} 대신 들어갈 벤치 선수를 누르세요.` : '나갈 선수를 먼저 고르세요.';
  const dialog = el('div', { className: 'bench-dialog', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': '벤치 · 교체' } }, [
    el('div', { className: 'bench-dialog__box' }, [
      el('div', { className: 'bench-dialog__head' }, [
        el('h2', { className: 'bench-dialog__title', text: '벤치 · 교체' }),
        el('p', { className: 'bench-dialog__hint', text: hint })
      ]),
      el('div', { className: 'bench-dialog__cols' }, [
        el('div', { className: 'bench-dialog__col' }, [el('h3', { text: '코트 위' }), el('ul', { className: 'bench-dialog__list' }, courtRows)]),
        el('div', { className: 'bench-dialog__col' }, [el('h3', { text: '벤치 (쉬는 동안 회복)' }), el('ul', { className: 'bench-dialog__list' }, benchRows)])
      ]),
      el('div', { className: 'bench-dialog__foot' }, [
        el('label', { className: 'bench-dialog__auto' }, [autoBox, '자동 교체: 지친 선수를 AI가 알아서 바꿔요 (쉬던 주전은 회복하면 다시 들어가요)']),
        close
      ])
    ])
  ]);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) view.onBench(false);
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') view.onBench(false);
  });
  return dialog;
}
