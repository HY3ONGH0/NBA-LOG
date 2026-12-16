# Basketball Log

NBA 선수 수집형 + 턴제 전략 농구 + 로그라이크 웹 게임. 개인 학습용 비상업 프로젝트입니다.

- 순수 HTML / CSS / JavaScript (ES Modules), 프레임워크와 빌드 도구 없음
- 실제 선수 사진, NBA 로고, 팀 로고를 쓰지 않습니다. 팀은 도시 이름과 팀 색만 사용합니다.

## 실행 방법

ES Modules와 JSON 불러오기 때문에 `index.html`을 더블클릭하면 실행되지 않습니다. 아래 중 하나로 실행하세요.

1. **GitHub Pages (추천)**: 저장소 Settings → Pages → Branch를 `main` / `(root)`로 저장하면
   `https://hy3ongh0.github.io/NBA-LOG/` 주소에서 바로 실행됩니다.
2. **내 컴퓨터**: 이 폴더에서 `python -m http.server 8000` 실행 후 브라우저에서 `http://localhost:8000` 열기.

## 진행 상황

| 버전 | 내용 | 상태 |
|---|---|---|
| v0.1 | 메인 메뉴 | 완료 |
| v0.2 | 팀 편성 화면, 코스트, 화면 이동 | 예정 |
| v0.3 | 선수 카드 UI, 카드 상세, 대표 선수 20명 | 예정 |

## 폴더 구조 (현재)

```
NBA-LOG/
├── index.html
├── css/
│   ├── base.css       공통 색 · 글꼴 · 버튼
│   └── screens.css    화면별 배치
└── js/
    ├── main.js        시작점, 화면 전환
    └── ui/
        ├── dom.js     요소 만들기 도우미
        └── mainMenu.js 메인 메뉴 화면
```
