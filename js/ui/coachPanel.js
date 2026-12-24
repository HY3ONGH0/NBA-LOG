// =========================================
// coachPanel.js : 감독 고르기 (v1.7)
// 팀 편성 화면 요약 칸의 "감독" 상자 → 누르면 감독 고르기 창
// =========================================
import { el } from './dom.js';
import { getState, setCoach } from '../core/state.js';
import { describeCoach } from '../engine/coach.js';

/** 팀 편성 요약 칸의 감독 상자 (누르면 창이 열린다) */
export function createCoachBox(redraw) {
  const { data, save } = getState();
  const coach = data.coachesById[save.coach];
  const button = el('button', {
    className: 'stat-box coach-box',
    attrs: { type: 'button', title: coach ? `${coach.nameKo} · ${coach.style} — 눌러서 감독 바꾸기` : '감독을 골라요' }
  }, [
    el('span', { className: 'stat-box__row' }, [
      el('span', { className: 'stat-box__label', text: '감독 ▾' }),
      el('span', { className: 'coach-box__style', text: coach ? coach.style : '' })
    ]),
    el('span', { className: 'coach-box__name', text: coach ? coach.nameKo : '없음' })
  ]);
  button.addEventListener('click', () => {
    document.body.append(createCoachDialog(() => {
      redraw();
      document.querySelector('.coach-box')?.focus();
    }));
    document.querySelector('.coach-dialog .coach-row.is-current, .coach-dialog .coach-row')?.focus();
  });
  return button;
}

/** 감독 한 명 줄 */
function createCoachRow(coach, current, data, onPick) {
  const isCurrent = coach.coachId === current;
  const button = el('button', {
    className: `coach-row${isCurrent ? ' is-current' : ''}`,
    attrs: { type: 'button', 'aria-pressed': String(isCurrent), 'data-coach': coach.coachId }
  }, [
    el('span', { className: 'coach-row__head' }, [
      el('span', { className: 'coach-row__name', text: coach.nameKo }),
      el('span', { className: 'coach-row__en', text: coach.name }),
      isCurrent ? el('span', { className: 'strategy-row__now', text: '지금' }) : null
    ].filter(Boolean)),
    el('span', { className: 'coach-row__style', text: coach.style }),
    el('span', { className: 'coach-row__desc', text: coach.desc }),
    el('ul', { className: 'coach-row__lines' }, describeCoach(coach, data.match).map((line) => el('li', { text: line })))
  ]);
  button.addEventListener('click', () => onPick(coach.coachId));
  return el('li', {}, [button]);
}

/** 감독 고르기 창 */
export function createCoachDialog(onClose) {
  const { data, save } = getState();
  const close = () => {
    dialog.remove();
    onClose();
  };
  const pick = (coachId) => {
    setCoach(coachId);
    close();
  };
  const closeButton = el('button', { className: 'chip-button', text: '닫기', attrs: { type: 'button' } });
  closeButton.addEventListener('click', close);
  const dialog = el('div', { className: 'bench-dialog coach-dialog', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': '감독 고르기' } }, [
    el('div', { className: 'bench-dialog__box coach-dialog__box' }, [
      el('div', { className: 'bench-dialog__head' }, [
        el('h2', { className: 'bench-dialog__title', text: '감독 고르기' }),
        el('p', { className: 'bench-dialog__hint', text: '감독은 팀 전체나 특정 포지션을 강하게 해요. 경기는 감독의 주 전략으로 시작해요.' })
      ]),
      el('ul', { className: 'coach-list' }, data.coaches.map((coach) => createCoachRow(coach, save.coach, data, pick))),
      el('div', { className: 'bench-dialog__foot' }, [
        el('span', { className: 'strategy-dialog__opp', text: '상대 팀에도 감독이 있어요 (경기 고르기 화면에서 볼 수 있어요).' }),
        closeButton
      ])
    ])
  ]);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  return dialog;
}
