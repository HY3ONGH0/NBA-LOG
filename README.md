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
| v0.2 | 팀 편성 화면, 코스트, 화면 이동 | 완료 |
| v0.3 | 선수 카드 UI, 카드 상세, 대표 선수 20명, OVR 계산 | 완료 |
| v0.4 | 컬렉션 화면 (검색, 포지션 · 희귀도 필터, 정렬) | 완료 |
| v0.5 | Coin · Shard, 팩 상점 · 개봉, 자동 저장, 설정(저장 초기화) | 완료 |
| v0.6 | 시즌 카드 14장 추가(총 34장), 시즌 팩 · 2010년대, 다른 시즌 카드 보기 | 완료 |
| v0.65 | 카드 성장 (레벨, 경험치, 한계 돌파, 잠재력, EX 각성) + 카드 진화 디자인 BASE → HOLO → PRISM → EX | 완료 |
| v0.7 | 빠른 경기: 상대 고르기, 경기 화면(코트 · 도트 선수 · 스코어보드 · 행동 버튼 · 기록), 임시 판정 | 완료 |
| v0.8 | 확률 엔진: 수비수 · 포지션 · 상황 보정, 확률 근거 패널, 주사위 공개, 같은 시드 = 같은 결과 | 완료 |
| v0.9 | 상대 AI: 기대 득점 계산(패스·돌파 한 수 앞), 팀 성향 · 난이도별 실력, AI 판단 이유 표시, 내 공격 AI에게 맡기기 | 완료 |
| v1.0 | 첫 플레이 버전: 경기 보상(Coin · Shard · 카드 경험치 · 첫 승 보너스), 전적 저장(saveVersion 2), 결과 기록표 · MVP, 연습 경기, 게임 방법 | 완료 |
| v1.05 | 중간점검 반영: 로그인 · 회원가입(이 브라우저 계정), 깔끔한 글꼴, 크롬북 · 패드 화면 맞춤, 슛 · 패스 · 돌파 · 덩크 · 리바운드 애니메이션과 성공 · 실패 배너 | 완료 |
| v1.06 | 선수 움직임(빈자리 찾기 · 컷) · 오픈 찬스(OPEN · WIDE OPEN이 슛 확률에 반영) · 자리별 슛(3점 라인 · 골밑) · 전술 6가지(픽앤롤 · 픽앤팝 · 오프볼 스크린 · 아이솔레이션 · 포스트업 · 백도어 컷, 선수 능력치로 파트너 선택) | 완료 |
| v1.07 | 살아 있는 경기: 수비 턴(수비 작전 5가지 · 예상 실점 표시, 상대 AI도 수비 작전), 경기 흐름(런 · 핫핸드 · 속공 · 블록 · 앤드원 · 버저비터 · 클러치 · 작전 타임), 슛 타이밍 미터, 드리블 · 수비 스텝 · 득점 번쩍 · 관중 · 샷클락 · 효과음 | 완료 |
| v1.1 | 스킬: skills.json의 "조건 + 효과"를 공통 해석기(js/engine/skills.js)가 처리 · 패시브 20개(확률 · 블록 · 리바운드 · 앤드원 · 기세 등) · 액티브 3개(Step-Back · The King · Lockdown, 경기당 횟수) · 확률 근거 ✦ 칩 · 코트 연출 · 상대 AI도 스킬 사용 | 완료 |
| v1.2 | 시너지 · 팀 케미: data/synergies.json (팀 케미 Lv1~4 · 선수 조합 6개 · 조건 시너지 4개, 한 행동 합계 상한), 스킬 해석기가 함께 처리, 라인업 시너지 칸 · 후보 ⚭ 표시 · 카드 상세 · 경기 ⚭ 칩 · 상대 시너지 미리 보기 | 완료 |
| v1.3 | 체력 · 벤치 · 교체: 선수별 체력(행동 · 공격마다 소모, 벤치 · 쿼터 · 작전 타임 회복, 구간별 피로 보정 · STAMINA 반영), 벤치 3칸 + 기본 벤치 카드 3장(saveVersion 3, 예전 저장에도 지급), 경기 중 교체 창 · 자동 교체, 상대 AI 교체, Mamba Mentality 체력 효과 | 완료 |
| v1.4 | 자신감 · 흐름: 선수별 Confidence(득점 · 실패 · 턴오버 · 어시스트 · 스틸 · 블록으로 변화, 구간별 슛 · 돌파 보정, 쿼터마다 보통으로 회귀), Momentum 흐름 게이지(득점 · 수비 성공으로 쌓이고 식음, 작전 타임으로 꺾기, AI 작전 타임 기준), 콜드핸드(연속 실패 COLD), The King 팀원 자신감 효과 | 완료 |
| v1.5 | 클러치 · 성격 · Legacy: 선수별 clutch 수치(클러치 타임 슛 · 돌파 보정, 피로 페널티 최대 절반 경감, 연장전은 항상 클러치), 성격 6가지(리더 · 침착 · 공격적 · 승부욕 · 강심장 · 베테랑), 레전드 5명의 Legacy(data/legacies.json, 경기당 1번 · 클러치 타임 전용, 금색 버튼 · 전용 배너), 카드 상세 클러치 · 성격 · Legacy 칸, 액티브 스킬 코드 분리(activeSkills.js) | 완료 |
| v1.6 | 팀 공격 전략: 균형 · 픽앤롤 중심 · 모션 오펜스 · 아이솔레이션 · 런앤건(data/match.json의 strategies), 쿼터마다 · 작전 타임마다 바꿀 기회, 상대 팀 전략(teams.json)과 4쿼터 추격 AI, 보라색 전략 칩 · 전략 창 | 완료 |
| v1.7 | 감독 6명(data/coaches.json): 팀 전체 · 포지션별 효과(스킬 해석기로 처리, ◈ 칩), 주 전략(경기 시작 전략 · 좋은 효과 x1.5), 시너지 · 자신감 · 체력 · 속공 보정. 팀 편성 화면 감독 칸 · 감독 고르기 창, 상대 팀 감독, saveVersion 4 | 완료 |

## 폴더 구조 (현재)

```
NBA-LOG/
├── index.html
├── css/
│   ├── base.css          공통 색 · 글꼴 · 버튼
│   ├── card.css          선수 카드 · 카드 상세 창
│   ├── growth.css        카드 진화 단계 · 성장 칸
│   ├── screens.css       화면별 배치
│   ├── shop.css          팩 상점 · 팩 개봉 · 설정
│   ├── match.css         빠른 경기 · 경기 화면 · 결과
│   ├── help.css          게임 방법 · 경기 보상 · 기록표
│   ├── animation.css     코트 애니메이션 · 결과 배너
│   ├── login.css         로그인 · 회원가입
│   ├── tactics.css       OPEN 표시 · 전술 버튼 (v1.06)
│   ├── live.css          드리블 · 수비 스텝 · 샷클락 · 흐름 · 슛 미터 · 수비 작전 (v1.07)
│   ├── skills.css        스킬 칩 · 액티브 스킬 버튼 · 코트 ✦ · 발동 배너 (v1.1)
│   ├── stamina.css       체력 막대 · 벤치 칸 · 교체 창 (v1.3)
│   ├── mental.css        흐름 게이지 · 자신감 · 콜드핸드 (v1.4)
│   ├── clutch.css        클러치 · 성격 · Legacy (v1.5)
│   ├── strategy.css      팀 전략 · 감독 (v1.6~)
│   └── layout.css        화면 비율 맞추기 (크롬북 · 패드 · PC, 마지막에 불러옴)
├── data/                 밸런스 · 선수 데이터 (코드에 숫자를 직접 쓰지 않음)
│   ├── config.json       코스트 한도, 포지션 페널티, OVR 가중치, 능력치 묶음
│   ├── players.json      선수 공통 정보 (20명, v1.5: clutch · 성격 · Legacy)
│   ├── cards.json        시즌 카드 34장 (능력치 16개, 희귀도, 코스트, 스킬)
│   ├── skills.json       스킬 이름 · 설명 · 조건 + 효과 (v1.1)
│   ├── legacies.json     레전드 전용 Legacy 5개 (v1.5)
│   ├── coaches.json      감독 6명 (v1.7)
│   ├── synergies.json    팀 케미 단계 · 시너지 조합 · 조건 (v1.2)
│   ├── franchises.json   팀 도시 이름 · 팀 색 (로고 없음)
│   ├── teams.json        상대 가상 팀 (이름 · 색 · 선수 · 성향)
│   ├── match.json        경기 규칙 (쿼터, 공격 수, 행동 수, 확률 숫자, 코트 자리 · 오픈 · 움직임 · 전술, 흐름 · 수비 작전 · 슛 미터)
│   ├── rewards.json      경기 보상 (난이도별 Coin · Shard, 경험치, 첫 승 보너스, MVP 점수)
│   ├── growth.json       레벨 상한 · 경험치 · 돌파 비용 · 잠재력 · EX
│   └── packs.json        팩 가격 · 장수 · 희귀도 확률 (화면 표시 = 실제 확률)
└── js/
    ├── main.js           시작점, 데이터 불러오기, 화면 전환
    ├── core/
    │   ├── dataLoader.js JSON 불러오기 + 데이터 검사 (실패 시 화면에 오류 표시)
    │   ├── rng.js        시드 난수 (같은 시드 = 같은 결과)
    │   ├── accounts.js   로그인 · 회원가입 (계정은 이 브라우저에만, 계정마다 저장 따로)
    │   ├── save.js       localStorage 저장 · 버전 변환 · 망가진 데이터 처리
    │   └── state.js      현재 게임 상태 (바뀔 때마다 자동 저장)
    ├── engine/           계산 로직 (DOM 접근 없음)
    │   ├── lineupRules.js 코스트 · 중복 · 포지션 적합도 검사
    │   ├── collectionFilter.js 컬렉션 검색 · 필터 · 정렬
    │   ├── packs.js      팩 뽑기 · 중복 → Shard
    │   ├── match.js      경기 진행 (공격 · 슛 · 리바운드 · 쿼터 · 연장)
    │   ├── probability.js 행동별 성공 확률 (자리 · 오픈 · 전술 포함)
    │   ├── movement.js   코트 위 자리 · 오픈 정도 · 공 없는 선수 움직임
    │   ├── tactics.js    전술 파트너 고르기 · 성공/실패 효과
    │   ├── possession.js 공격 시작 대형 · 행동 성공 후 코트 변화 · 리바운드 · 공격 끝
    │   ├── matchClock.js 경기 시간 · 쿼터 이름 · 기록 한 줄
    │   ├── defense.js    수비 작전 (압박 · 골밑 사수 · 더블팀 · 스위치)
    │   ├── flow.js       경기 흐름 (런 · 핫핸드 · 속공 · 앤드원 · 블록 · 작전 타임)
    │   ├── synergy.js    시너지 · 팀 케미 찾기 (조합 · 조건 · 같은 프랜차이즈)
    │   ├── stamina.js    체력: 소모 · 회복 · 피로 보정 (v1.3)
    │   ├── mental.js     자신감 · 흐름 게이지 (v1.4)
    │   ├── clutch.js     클러치 수치 · 클러치 피로 경감 (v1.5)
    │   ├── personality.js 성격 효과 (v1.5)
    │   ├── activeSkills.js 액티브 스킬 · Legacy 사용 (v1.5, skills.js에서 분리)
    │   ├── strategy.js   팀 공격 전략 (v1.6)
    │   ├── coach.js      감독 효과 (v1.7)
    │   ├── bench.js      벤치 · 교체 · AI 교체 · 뛴 선수 기록 (v1.3)
    │   ├── specialActions.js 수비 작전 · 작전 타임 · 스킬 · 교체 (주사위 없는 선택)
    │   ├── skills.js     스킬 해석기 (조건 + 효과 → 확률 · 블록 · 리바운드 보정, 액티브 스킬 사용)
    │   ├── ai.js         상대 팀 AI (기대 득점 · 성향 · 실력)
    │   ├── rewards.js    경기 보상 · 전적 · MVP · 경기 시드
    │   ├── teamBuilder.js 경기에 나갈 두 팀 만들기
    │   ├── growth.js     레벨 · 경험치 · 한계 돌파 · 잠재력 · EX · 진화 단계
    │   └── ovr.js        OVR 계산 (포지션별 가중치 + 포지션 보정)
    └── ui/               화면 그리기
        ├── dom.js        요소 만들기 도우미
        ├── mainMenu.js   메인 메뉴
        ├── lineup.js     팀 편성
        ├── lineupCandidates.js 팀 편성 후보 목록
        ├── collection.js 컬렉션
        ├── shop.js       팩 상점
        ├── packOpening.js 팩 개봉 연출
        ├── settings.js   설정
        ├── wallet.js     Coin · Shard 표시
        ├── matchSelect.js 빠른 경기 상대 고르기
        ├── login.js      로그인 · 회원가입 화면
        ├── toast.js      잠깐 뜨는 알림
        ├── match.js      경기 화면 진행 (행동 → 애니메이션 재생)
        ├── matchPanels.js 경기 화면 부분 (스코어보드 · 행동 버튼 · 기록)
        ├── court.js      코트 · 선수 자리 · OPEN 표시
        ├── courtAnimation.js 공 · 슛 · 리바운드 연출 · 성공/실패 배너
        ├── courtMotion.js 돌파 · 전술 연출 · 선수들이 새 자리로 움직이기
        ├── courtEvents.js 리바운드 · 블록 · 앤드원 · 속공 · 작전 타임 · 관중 연출
        ├── defensePanel.js 수비 차례: 수비 작전 고르기
        ├── skillPanel.js 액티브 스킬 버튼 · 선수 스킬 꼬리표
        ├── synergyPanel.js 시너지 칸 · 후보 ⚭ 표시 · 카드 상세 시너지
        ├── benchPanel.js 경기 중 벤치 · 교체 창 · 체력 막대 (v1.3)
        ├── mentalPanel.js 흐름 게이지 · 자신감 표시 (v1.4)
        ├── clutchPanel.js 클러치 · 성격 · Legacy 표시 (v1.5)
        ├── strategyPanel.js 경기 중 전략 버튼 · 전략 창 (v1.6)
        ├── coachPanel.js 팀 편성 감독 칸 · 감독 고르기 창 (v1.7)
        ├── shotMeter.js  슛 타이밍 미터
        ├── sound.js      효과음 (Web Audio로 직접 만듦, 끌 수 있음)
        ├── matchResult.js 경기 결과 · 보상
        ├── boxScore.js   선수별 기록표
        ├── help.js       게임 방법
        ├── probabilityPanel.js 확률 근거 패널
        ├── sprite.js     도트 선수 캐릭터
        ├── cardView.js   카드 한 장 그리기
        └── cardDetail.js 카드 상세 창
```
