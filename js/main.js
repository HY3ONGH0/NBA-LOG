// =========================================
// main.js : 게임 시작점. 데이터를 불러오고 화면 전환을 담당한다.
// =========================================
import { loadGameData } from './core/dataLoader.js';
import { initState, enterProfile, getState } from './core/state.js';
import { showStartNotice } from './ui/toast.js';
import { getAutoLoginProfile } from './core/accounts.js';
import { el } from './ui/dom.js';
import { renderMainMenu } from './ui/mainMenu.js';
import { renderLineup } from './ui/lineup.js';
import { renderCollection } from './ui/collection.js';
import { renderShop } from './ui/shop.js';
import { renderSettings } from './ui/settings.js';
import { renderMatchSelect } from './ui/matchSelect.js';
import { renderMatch } from './ui/match.js';
import { renderHelp } from './ui/help.js';
import { renderLogin } from './ui/login.js';

// 현재 게임 버전 (화면 왼쪽 위에 표시)
const GAME_VERSION = 'v1.05';

// 화면 이름 → 화면을 만드는 함수. 새 화면을 만들면 여기에 한 줄 추가한다.
const SCREENS = {
  mainMenu: renderMainMenu,
  lineup: renderLineup,
  collection: renderCollection,
  shop: renderShop,
  settings: renderSettings,
  matchSelect: renderMatchSelect,
  match: renderMatch,
  help: renderHelp,
  login: renderLogin
};

const app = document.getElementById('app');

/**
 * 화면을 바꾼다. 이전 화면은 지우고 새 화면을 그린다.
 * @param {string} screenName - SCREENS에 있는 화면 이름
 */
function goTo(screenName) {
  // 로그인하지 않았으면 어떤 화면이든 로그인 화면으로
  if (screenName !== 'login' && !getState().save) screenName = 'login';
  const render = SCREENS[screenName];
  if (!render) {
    console.error(`[main] 없는 화면 이름입니다: ${screenName}`);
    return;
  }
  app.replaceChildren(render({ version: GAME_VERSION, goTo }));
  window.scrollTo(0, 0);
}

/** 데이터를 못 불러왔을 때 게임이 멈추지 않고 이유를 보여 준다. */
function showLoadError(error) {
  console.error('[main] 데이터 불러오기 실패:', error);
  app.replaceChildren(
    el('main', { className: 'load-error', attrs: { role: 'alert' } }, [
      el('h1', { text: '게임 데이터를 불러오지 못했어요' }),
      el('p', { text: error.message }),
      el('p', { className: 'load-error__hint', text: 'index.html을 더블클릭해서 열었다면, GitHub Pages 주소나 로컬 서버(python -m http.server)로 열어 주세요.' })
    ])
  );
}

async function start() {
  app.replaceChildren(el('p', { className: 'loading', text: '불러오는 중…' }));
  try {
    const data = await loadGameData();
    initState(data);
  } catch (error) {
    showLoadError(error);
    return;
  }
  // 로그인 유지한 계정이 있으면 바로 메인으로, 없으면 로그인 화면 (v1.05)
  const profile = getAutoLoginProfile();
  if (profile) {
    enterProfile(profile);
    goTo('mainMenu');
    showStartNotice();
  } else {
    goTo('login');
  }
}

start();
