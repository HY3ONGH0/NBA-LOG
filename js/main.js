// =========================================
// main.js : 게임 시작점. 화면 전환을 담당한다.
// =========================================
import { renderMainMenu } from './ui/mainMenu.js';

// 현재 게임 버전 (화면 왼쪽 위에 표시)
const GAME_VERSION = 'v0.1';

// 화면 이름 → 화면을 만드는 함수
// 새 화면을 만들면 여기에 한 줄 추가한다. (예: lineup: renderLineup)
const SCREENS = {
  mainMenu: renderMainMenu
};

const app = document.getElementById('app');

/**
 * 화면을 바꾼다. 이전 화면은 지우고 새 화면을 그린다.
 * @param {string} screenName - SCREENS에 있는 화면 이름
 */
function goTo(screenName) {
  const render = SCREENS[screenName];
  if (!render) {
    console.error(`[main] 없는 화면 이름입니다: ${screenName}`);
    return;
  }
  app.replaceChildren(render({ version: GAME_VERSION, goTo }));
  window.scrollTo(0, 0);
}

goTo('mainMenu');
