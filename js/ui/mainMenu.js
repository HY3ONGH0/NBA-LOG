// =========================================
// mainMenu.js : 메인 메뉴 화면 그리기
// =========================================
import { el } from './dom.js';
import { createWallet } from './wallet.js';
import { getState, leaveProfile } from '../core/state.js';

// 메뉴 목록. screen이 있으면 누를 수 있고, 없으면 "준비 중"으로 비활성화된다.
// 새 화면을 만들면 여기서 screen만 채우면 된다.
const MENU_ITEMS = [
  { label: '빠른 경기', screen: 'matchSelect' },
  { label: '런 시작', readyIn: 'v2.0' },
  { label: '팀 편성', screen: 'lineup' },
  { label: '컬렉션', screen: 'collection' },
  { label: '팩 상점', screen: 'shop' },
  { label: '게임 방법', screen: 'help' },
  { label: '설정', screen: 'settings' }
];

// 오른쪽 "개발 진행 상황" 패널에 보여 줄 내용
const ROADMAP = [
  { version: 'v0.1', title: '메인 메뉴' },
  { version: 'v0.2', title: '팀 편성 · 코스트' },
  { version: 'v0.3', title: '선수 카드 시스템' },
  { version: 'v0.4', title: '컬렉션' },
  { version: 'v0.5', title: '재화 · 팩 · 저장' },
  { version: 'v0.6', title: '시즌 카드' },
  { version: 'v0.65', title: '카드 성장 · 진화' },
  { version: 'v0.7', title: '경기 화면' },
  { version: 'v0.8', title: '확률 엔진' },
  { version: 'v0.9', title: '상대 AI' },
  { version: 'v1.0', title: '첫 플레이 버전' },
  { version: 'v1.05', title: '중간점검: 로그인 · 연출 · 화면 맞춤' },
  { version: 'v1.06', title: '선수 움직임 · 오픈 찬스 · 전술' },
  { version: 'v1.07', title: '살아 있는 경기: 수비 턴 · 흐름 · 슛 미터' },
  { version: 'v1.1', title: '스킬: 패시브 · 액티브' },
  { version: 'v1.2', title: '시너지 · 팀 케미' },
  { version: 'v1.3', title: '체력 · 벤치 · 교체' },
  { version: 'v1.4', title: 'Confidence · Momentum · 핫/콜드 핸드' },
  { version: 'v1.5', title: 'Clutch · Personality · Legacy' },
  { version: 'v1.6', title: '전략: Pick & Roll · Motion · Isolation · Fast Break' },
  { version: 'v1.7', title: '감독' },
  { version: 'v1.8', title: '홈코트' },
  { version: 'v2.0', title: '로그라이크 런' }
];

/**
 * 메인 메뉴 화면을 만들어 돌려준다.
 * @param {object} ctx
 * @param {string} ctx.version - 현재 게임 버전 (예: 'v0.1')
 * @param {(screen: string) => void} ctx.goTo - 다른 화면으로 이동하는 함수
 * @returns {HTMLElement}
 */
export function renderMainMenu({ version, goTo }) {
  const root = el('main', { className: 'main-menu' });

  root.append(
    createCourt(),
    createTopBar(version, goTo),
    el('div', { className: 'main-menu__body' }, [
      createLeftColumn(goTo),
      createProgressPanel(version)
    ]),
    el('footer', { className: 'main-menu__footer' }, [
      el('span', { text: '개인 학습용 비상업 프로젝트 · 실제 선수 사진, NBA·팀 로고 미사용' }),
      el('span', { className: 'num', text: '© BASKETBALL LOG' })
    ])
  );

  return root;
}

// 배경 코트 선 (장식용 SVG, 화면 읽기 프로그램은 건너뜀)
function createCourt() {
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('class', 'main-menu__court');
  svg.setAttribute('viewBox', '0 0 1280 800');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', '#161c28');
  svg.setAttribute('stroke-width', '4');

  const shapes = [
    ['rect', { x: 40, y: 40, width: 1200, height: 720 }],
    ['line', { x1: 640, y1: 40, x2: 640, y2: 760 }],
    ['circle', { cx: 640, cy: 400, r: 90 }],
    ['rect', { x: 1000, y: 260, width: 240, height: 280 }],
    ['circle', { cx: 1000, cy: 400, r: 70 }],
    ['path', { d: 'M1240 120 A 300 300 0 0 0 1240 680' }],
    ['rect', { x: 40, y: 260, width: 240, height: 280 }],
    ['circle', { cx: 280, cy: 400, r: 70 }],
    ['path', { d: 'M40 120 A 300 300 0 0 1 40 680' }]
  ];
  for (const [tag, attrs] of shapes) {
    const shape = document.createElementNS(svgNs, tag);
    for (const [name, value] of Object.entries(attrs)) shape.setAttribute(name, value);
    svg.append(shape);
  }
  return svg;
}

function createTopBar(version, goTo) {
  return el('header', { className: 'main-menu__topbar' }, [
    el('span', { className: 'version-tag', text: version }),
    el('span', { className: 'main-menu__build', text: '개발 빌드' }),
    createWallet(getState().save.collection),
    createAccount(goTo)
  ]);
}

/** 로그인한 계정과 로그아웃 버튼 (v1.05) */
function createAccount(goTo) {
  const logout = el('button', { className: 'chip-button', text: '로그아웃', attrs: { type: 'button' } });
  logout.addEventListener('click', () => {
    leaveProfile();
    goTo('login');
  });
  return el('div', { className: 'account-chip' }, [
    el('span', {}, [el('b', { text: getState().profile?.nickname ?? '' }), '님']),
    logout
  ]);
}

function createLeftColumn(goTo) {
  const title = el('div', {}, [
    el('p', { className: 'main-menu__kicker', text: 'NBA 카드 수집 · 턴제 전략 농구 · 로그라이크' }),
    el('h1', { className: 'logo' }, [
      'BASKETBALL',
      el('br'),
      el('span', { className: 'logo__accent', text: 'LOG' })
    ])
  ]);

  const nav = el('nav', { className: 'main-menu__nav', attrs: { 'aria-label': '메인 메뉴' } });
  for (const item of MENU_ITEMS) {
    nav.append(createMenuButton(item, goTo));
  }

  return el('div', { className: 'main-menu__left' }, [title, createRecord(), nav]);
}

/** 경기 전적 한 줄 (v1.0) */
function createRecord() {
  const { records } = getState().save;
  if (records.matches === 0) {
    return el('p', { className: 'main-menu__record', text: '아직 치른 경기가 없어요. 빠른 경기로 첫 승을 노려 보세요!' });
  }
  const rate = Math.round((records.wins / records.matches) * 100);
  return el('p', { className: 'main-menu__record' }, [
    '전적 ',
    el('strong', { text: `${records.wins}승 ${records.losses}패` }),
    ` · 승률 ${rate}%`
  ]);
}

function createMenuButton(item, goTo) {
  const isReady = Boolean(item.screen);
  const button = el('button', {
    className: 'menu-button',
    attrs: { type: 'button', disabled: !isReady }
  }, [
    item.label,
    el('span', {
      className: 'menu-button__tag',
      text: isReady ? '▶' : `준비 중 · ${item.readyIn}`
    })
  ]);

  if (isReady) {
    button.addEventListener('click', () => goTo(item.screen));
  }
  return button;
}

function createProgressPanel(currentVersion) {
  const currentIndex = ROADMAP.findIndex((step) => step.version === currentVersion);
  const list = el('ol', { className: 'progress-list' });

  ROADMAP.forEach((step, index) => {
    let modifier = '';
    let state = '예정';
    if (index < currentIndex) {
      modifier = ' progress-item--done';
      state = '완료';
    } else if (index === currentIndex) {
      modifier = ' progress-item--current';
      state = '현재 버전';
    }
    list.append(el('li', { className: `progress-item${modifier}` }, [
      el('span', { className: 'progress-item__ver', text: step.version }),
      el('span', { text: step.title }),
      el('span', { className: 'progress-item__state', text: state })
    ]));
  });

  return el('section', { className: 'progress-panel', attrs: { 'aria-labelledby': 'progress-title' } }, [
    el('h2', { className: 'progress-panel__title', text: '개발 진행 상황', attrs: { id: 'progress-title' } }),
    el('p', { className: 'progress-panel__desc', text: '버전마다 기능이 하나씩 열립니다.' }),
    list
  ]);
}
