// =========================================
// settings.js : 설정 화면 (저장 정보, 저장 초기화, 개발용 코인)
// =========================================
import { el } from './dom.js';
import { getState, resetAllData, addDevCoin, addDevShard, setSetting } from '../core/state.js';
import { getActiveSaveKey } from '../core/save.js';

/**
 * @param {{ goTo: (screen: string) => void, version: string }} ctx
 */
export function renderSettings({ goTo, version }) {
  const root = el('main', { className: 'settings' });
  const view = { confirming: false, message: '' };

  function redraw() {
    const { data, save } = getState();
    const back = el('button', { className: 'back-button', text: '◀ 메인', attrs: { type: 'button' } });
    back.addEventListener('click', () => goTo('mainMenu'));
    const ownedCount = Object.keys(save.collection.cards).length;

    root.replaceChildren(
      el('header', { className: 'lineup__header' }, [
        back,
        el('h1', { className: 'lineup__title', text: '설정' })
      ]),
      el('div', { className: 'settings__body' }, [
        createSection('저장 정보', [
          el('dl', { className: 'save-info' }, [
            ...pair('게임 버전', version),
            ...pair('저장 버전', `saveVersion ${save.saveVersion}`),
            ...pair('계정', `${getState().profile?.nickname ?? '-'} (이 브라우저에만 저장)`),
            ...pair('저장 위치', `이 브라우저 localStorage · ${getActiveSaveKey()}`),
            ...pair('보유 카드', `${ownedCount} / ${data.cards.length}장`),
            ...pair('Coin · Shard', `${save.collection.coin.toLocaleString('ko-KR')} · ${save.collection.shard.toLocaleString('ko-KR')}`),
            ...pair('열어 본 팩', `${save.collection.packsOpened}개`)
          ]),
          el('p', { className: 'settings__note', text: '진행 상황은 바뀔 때마다 자동 저장돼요. 다른 브라우저나 기기와는 공유되지 않아요.' })
        ]),
        createSection('경기 설정', [
          el('div', { className: 'settings__buttons' }, [
            createToggle('효과음', save.settings.sound !== false, (on) => setSetting('sound', on), redraw),
            createToggle('슛 타이밍 미터', save.settings.shotMeter !== false, (on) => setSetting('shotMeter', on), redraw)
          ]),
          el('p', { className: 'settings__note', text: '슛 타이밍 미터를 끄면 슛 버튼을 누르는 즉시 보정 없이 쏴요. 경기 화면의 "소리" 버튼으로도 효과음을 바꿀 수 있어요.' })
        ]),
        createSection('저장 초기화', [
          el('p', { className: 'settings__note', text: '카드, Coin, Shard, 라인업이 모두 처음 상태로 돌아가요. 되돌릴 수 없어요.' }),
          createResetControls(view, redraw)
        ]),
        createSection('개발 · 테스트용', [
          el('p', { className: 'settings__note', text: `팩 개봉 · 카드 성장을 시험해 보기 위한 버튼이에요. 게임 안 재화만 늘어나며 실제 돈과는 관계없어요. (경기 보상은 v0.7부터)` }),
          el('div', { className: 'settings__buttons' }, [createDevCoinButton(data, view, redraw), createDevShardButton(data, view, redraw)])
        ]),
        view.message ? el('p', { className: 'settings__message', text: view.message, attrs: { role: 'status' } }) : null
      ].filter(Boolean))
    );
  }

  redraw();
  return root;
}

function createSection(title, children) {
  return el('section', { className: 'settings__section' }, [
    el('h2', { className: 'settings__title', text: title }),
    ...children
  ]);
}

/** 켬 / 끔 버튼 (v1.07) */
function createToggle(label, on, change, redraw) {
  const button = el('button', { className: 'chip-button', text: `${label}: ${on ? '켬' : '끔'}`, attrs: { type: 'button', 'aria-pressed': String(on) } });
  button.addEventListener('click', () => {
    change(!on);
    redraw();
  });
  return button;
}

function pair(label, value) {
  return [el('dt', { text: label }), el('dd', { text: value })];
}

// 한 번 누르면 "정말 초기화할까요?"가 나오고, 한 번 더 눌러야 지워진다
function createResetControls(view, redraw) {
  if (!view.confirming) {
    const button = el('button', { className: 'danger-button', text: '저장 초기화', attrs: { type: 'button' } });
    button.addEventListener('click', () => {
      view.confirming = true;
      view.message = '';
      redraw();
      document.querySelector('.danger-button--confirm')?.focus();
    });
    return button;
  }
  const yes = el('button', { className: 'danger-button danger-button--confirm', text: '네, 초기화할게요', attrs: { type: 'button' } });
  const no = el('button', { className: 'chip-button', text: '취소', attrs: { type: 'button' } });
  yes.addEventListener('click', () => {
    resetAllData();
    view.confirming = false;
    view.message = '저장 데이터를 초기화했어요. 시작 카드 5장과 시작 Coin으로 다시 시작합니다.';
    redraw();
  });
  no.addEventListener('click', () => {
    view.confirming = false;
    view.message = '초기화를 취소했어요.';
    redraw();
  });
  return el('div', { className: 'settings__confirm', attrs: { role: 'alertdialog', 'aria-label': '저장 초기화 확인' } }, [
    el('p', { className: 'settings__warn', text: '정말 초기화할까요? 모든 카드와 재화가 사라져요.' }),
    el('div', { className: 'settings__buttons' }, [yes, no])
  ]);
}

function createDevCoinButton(data, view, redraw) {
  const amount = data.config.economy.devCoinAmount;
  const button = el('button', { className: 'chip-button', text: `테스트 Coin +${amount}`, attrs: { type: 'button' } });
  button.addEventListener('click', () => {
    addDevCoin();
    view.message = `테스트 Coin ${amount}을 받았어요.`;
    redraw();
  });
  return button;
}

function createDevShardButton(data, view, redraw) {
  const amount = data.config.economy.devShardAmount;
  const button = el('button', { className: 'chip-button', text: `테스트 Shard +${amount}`, attrs: { type: 'button' } });
  button.addEventListener('click', () => {
    addDevShard();
    view.message = `테스트 Shard ${amount}을 받았어요.`;
    redraw();
  });
  return button;
}
