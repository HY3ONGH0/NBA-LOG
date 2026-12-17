// =========================================
// login.js : 로그인 · 회원가입 화면 (v1.05)
// 계정은 이 브라우저에만 저장된다 (서버 없음). 온라인 계정은 v3.x에서.
// =========================================
import { el } from './dom.js';
import { enterProfile } from '../core/state.js';
import {
  loadProfiles, signUp, logIn, describeLegacySave, describeProfileSave, NICKNAME_MAX
} from '../core/accounts.js';
import { showToast, showStartNotice } from './toast.js';

/**
 * @param {{ goTo: (screen: string) => void, version: string }} ctx
 */
export function renderLogin({ goTo, version }) {
  const root = el('main', { className: 'login' });
  const view = {
    tab: loadProfiles().profiles.length ? 'login' : 'signup',
    selectedId: null,
    error: '',
    busy: false
  };

  function enter(profile, message) {
    enterProfile(profile);
    goTo('mainMenu');
    if (message) showToast(message, 5000);
    showStartNotice();
  }

  function redraw() {
    const { profiles } = loadProfiles();
    if (!view.selectedId && profiles.length) view.selectedId = profiles[profiles.length - 1].id;
    root.replaceChildren(
      el('div', { className: 'login__brand' }, [
        el('span', { className: 'version-tag', text: version }),
        el('p', { className: 'main-menu__kicker', text: 'NBA 카드 수집 · 턴제 전략 농구 · 로그라이크' }),
        el('h1', { className: 'logo' }, ['BASKETBALL', el('br'), el('span', { className: 'logo__accent', text: 'LOG' })]),
        el('p', { className: 'login__lead', text: '카드를 모으고, 팀을 짜고, 한 번의 공격마다 확률로 승부하세요.' })
      ]),
      el('section', { className: 'login__card', attrs: { 'aria-label': '로그인 · 회원가입' } }, [
        createTabs(),
        view.tab === 'login' ? createLoginForm(profiles) : createSignupForm(profiles),
        el('p', { className: 'login__note', text: '계정은 이 브라우저에만 저장돼요 (서버 없음). 다른 기기와 이어지는 온라인 계정은 v3.x에서 만들 예정이에요. PIN에는 진짜 비밀번호를 쓰지 마세요.' })
      ])
    );
    root.querySelector('[data-autofocus]')?.focus();
  }

  function createTabs() {
    const tab = (id, label) => {
      const button = el('button', {
        className: `login__tab${view.tab === id ? ' is-active' : ''}`,
        text: label,
        attrs: { type: 'button', role: 'tab', 'aria-selected': view.tab === id ? 'true' : 'false' }
      });
      button.addEventListener('click', () => {
        view.tab = id;
        view.error = '';
        redraw();
      });
      return button;
    };
    return el('div', { className: 'login__tabs', attrs: { role: 'tablist' } }, [tab('login', '로그인'), tab('signup', '회원가입')]);
  }

  // ---------- 로그인 ----------
  function createLoginForm(profiles) {
    if (!profiles.length) {
      const go = el('button', { className: 'menu-button', text: '회원가입 하러 가기', attrs: { type: 'button' } });
      go.addEventListener('click', () => {
        view.tab = 'signup';
        redraw();
      });
      return el('div', { className: 'login__form' }, [el('p', { className: 'login__empty', text: '이 기기에는 아직 계정이 없어요.' }), go]);
    }
    const selected = profiles.find((p) => p.id === view.selectedId) ?? profiles[0];
    const list = el('ul', { className: 'profile-list', attrs: { role: 'listbox', 'aria-label': '계정 고르기' } }, profiles.map((profile) => {
      const button = el('button', {
        className: `profile${profile.id === selected.id ? ' is-selected' : ''}`,
        attrs: { type: 'button', role: 'option', 'aria-selected': profile.id === selected.id ? 'true' : 'false' }
      }, [
        el('span', { className: 'profile__avatar', text: profile.nickname.slice(0, 1).toUpperCase(), attrs: { 'aria-hidden': 'true' } }),
        el('span', { className: 'profile__names' }, [
          el('b', { className: 'profile__name', text: profile.nickname }),
          el('span', { className: 'profile__sub', text: `${describeProfileSave(profile.id)}${profile.pinHash ? ' · PIN' : ''}` })
        ])
      ]);
      button.addEventListener('click', () => {
        view.selectedId = profile.id;
        view.error = '';
        redraw();
      });
      return el('li', {}, [button]);
    }));

    const pin = selected.pinHash ? createField('PIN 4자리', el('input', {
      className: 'login__input',
      attrs: { type: 'password', inputmode: 'numeric', autocomplete: 'current-password', maxlength: '4', name: 'pin', 'data-autofocus': '' }
    })) : null;
    const remember = createCheckbox('이 기기에서 로그인 유지', true);
    const submit = el('button', { className: 'menu-button login__submit', text: '이 계정으로 시작', attrs: { type: 'submit', disabled: view.busy } });
    const form = el('form', { className: 'login__form' }, [list, pin, remember.label, createError(), submit].filter(Boolean));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      view.busy = true;
      const result = await logIn(selected.id, form.querySelector('[name="pin"]')?.value ?? '', remember.input.checked);
      view.busy = false;
      if (!result.ok) {
        view.error = result.reason;
        redraw();
        return;
      }
      enter(result.profile, `${result.profile.nickname}님, 어서 오세요!`);
    });
    return form;
  }

  // ---------- 회원가입 ----------
  function createSignupForm(profiles) {
    const nickname = el('input', { className: 'login__input', attrs: { type: 'text', name: 'nickname', maxlength: String(NICKNAME_MAX), autocomplete: 'username', placeholder: '예: 스플래시', 'data-autofocus': '' } });
    const pin = el('input', { className: 'login__input', attrs: { type: 'password', inputmode: 'numeric', maxlength: '4', name: 'pin', autocomplete: 'new-password', placeholder: '비워 두면 PIN 없음' } });
    const pinConfirm = el('input', { className: 'login__input', attrs: { type: 'password', inputmode: 'numeric', maxlength: '4', name: 'pinConfirm', autocomplete: 'new-password' } });
    const remember = createCheckbox('이 기기에서 로그인 유지', true);
    const legacy = profiles.length === 0 ? describeLegacySave() : null;
    const submit = el('button', { className: 'menu-button login__submit', text: '가입하고 시작', attrs: { type: 'submit', disabled: view.busy } });
    const form = el('form', { className: 'login__form' }, [
      createField('닉네임 (2~12글자)', nickname),
      createField('PIN 숫자 4자리 (선택)', pin),
      createField('PIN 확인', pinConfirm),
      remember.label,
      legacy ? el('p', { className: 'login__legacy', text: `이 기기에 있던 진행 상황(${legacy.wins}승 ${legacy.losses}패 · Coin ${legacy.coin.toLocaleString('ko-KR')} · 카드 ${legacy.cards}장)을 새 계정이 그대로 이어받아요.` }) : null,
      createError(),
      submit
    ].filter(Boolean));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      view.busy = true;
      const result = await signUp(nickname.value, pin.value, pinConfirm.value, remember.input.checked);
      view.busy = false;
      if (!result.ok) {
        view.error = result.reason;
        redraw();
        root.querySelector('[name="nickname"]').value = nickname.value;
        return;
      }
      enter(result.profile, result.importedLegacy ? '가입 완료! 기존 진행 상황을 이어받았어요.' : `가입 완료! ${result.profile.nickname}님, 시작 카드 5장을 받았어요.`);
    });
    return form;
  }

  function createError() {
    return view.error ? el('p', { className: 'login__error', text: view.error, attrs: { role: 'alert' } }) : null;
  }

  redraw();
  return root;
}

function createField(label, input) {
  return el('label', { className: 'login__field' }, [el('span', { className: 'login__label', text: label }), input]);
}

function createCheckbox(text, checked) {
  const input = el('input', { attrs: { type: 'checkbox', checked } });
  return { input, label: el('label', { className: 'login__check' }, [input, el('span', { text })]) };
}
