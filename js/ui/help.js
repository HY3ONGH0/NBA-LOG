// =========================================
// help.js : 게임 방법 화면 (v1.0)
// 보상 숫자는 data/rewards.json에서 읽어 와서, 숫자를 바꿔도 설명이 따라 바뀐다.
// =========================================
import { el } from './dom.js';
import { getState } from '../core/state.js';

/**
 * @param {{ goTo: (screen: string) => void }} ctx
 */
export function renderHelp({ goTo }) {
  const { data } = getState();
  const { rewards, match, config } = data;
  const back = el('button', { className: 'back-button', text: '◀ 메인', attrs: { type: 'button' } });
  back.addEventListener('click', () => goTo('mainMenu'));

  const sections = [
    {
      title: '1. 팀 편성',
      lines: [
        `PG · SG · SF · PF · C 다섯 자리에 가진 카드를 넣어요. 코스트 합이 ${config.teamCostLimit}을 넘으면 경기를 할 수 없어요.`,
        '선수가 주 포지션이 아닌 자리에 서면 OVR이 조금 내려가요.'
      ]
    },
    {
      title: '2. 경기 진행',
      lines: [
        `${match.periods}쿼터 동안 두 팀이 번갈아 공격해요. 한 번 공격할 때 행동은 최대 ${match.maxActions}번이에요.`,
        '공을 가진 선수로 슛 · 돌파 · 패스 · 전술 중에 골라요. 서 있는 자리에 따라 할 수 있는 슛이 달라요: 3점 라인 밖은 3점슛, 안쪽은 미드레인지, 림 앞(골밑)은 레이업 · 덩크.',
        '공이 없는 동료들은 행동이 끝날 때마다 빈자리를 찾아 움직여요. 수비를 떨쳐 내면 OPEN · WIDE OPEN 표시가 붙고, 그 선수에게 패스해서 쏘면 슛 확률이 올라가요. 수비가 붙은 TIGHT는 내려가요.',
        '돌파에 성공하면 수비가 골밑으로 몰려서 밖에 있던 동료가 비기 쉬워요 (드라이브 앤 킥).',
        '전술: 픽앤롤(빅맨이 스크린 후 골밑으로) · 픽앤팝(슈팅 빅맨이 3점 라인으로) · 오프볼 스크린(슈터가 와이드 오픈) · 아이솔레이션(동료가 비켜 주고 1대1) · 포스트업(골밑 선수에게 넣어 주기) · 백도어 컷(수비 뒤로 빠져 골밑에서 받기). 파트너는 능력치를 보고 가장 잘 맞는 동료가 자동으로 정해져요.',
        '슛 버튼을 누르면 타이밍 미터가 나와요. 바늘이 가운데 초록 칸에 올 때 누르면 확률 보너스 (밝은 칸은 퍼펙트), 빨간 칸이면 손해예요. 가만히 두면 보정 없이 쏴요. 미터에 최종 확률이 먼저 나오고 그 확률로 판정해요.',
        '버튼의 %가 성공 확률이에요. 0~99 주사위가 확률보다 작으면 성공해요. 확률 근거 패널에서 왜 그 숫자인지 볼 수 있어요.',
        '행동을 고르면 코트에서 공이 날아가고, 가운데 배너로 성공 · 실패 · 리바운드 · 턴오버를 크게 보여 줘요.',
        '상대 공격도 한 동작씩 보여 주고, 기록에 AI가 왜 그 행동을 골랐는지 나와요. "건너뛰기"나 "연출 보통 → 빠르게 → 끄기"로 속도를 바꿀 수 있어요.'
      ]
    },
    {
      title: '3. 수비와 경기 흐름',
      lines: [
        '상대가 공격할 때는 수비 작전을 골라요: 기본 · 압박 · 골밑 사수 · 에이스 더블팀 · 스위치. 버튼의 숫자는 상대의 예상 득점이라 낮을수록 좋아요. 상대 AI도 내 공격에 맞춰 수비 작전을 바꿔요.',
        `흐름: 스코어보드 가운데 흐름 게이지가 기운 팀은 슛 확률이 올라가요 (자세한 건 7번). 작전 타임(경기당 ${match.flow.timeouts}번)으로 상대 흐름을 꺾을 수 있어요.`,
        `핫핸드: 한 선수가 ${match.flow.hotHand.makes}번 연속 넣으면 HOT! 다음 슛 +${match.flow.hotHand.bonus}%. 콜드핸드: ${match.flow.coldHand.misses}번 연속 놓치면 COLD… 다음 슛 ${match.flow.coldHand.penalty}%. 한 번 넣으면 풀려요.`,
        '스틸이나 수비 리바운드 뒤에는 속공이 나올 수 있어요 (빠른 팀일수록 자주). 블록 · 앤드원 · 버저비터 · 클러치 타임도 있어요.'
      ]
    },
    {
      title: '4. 스킬',
      lines: [
        `카드마다 고유 스킬이 있어요. 카드 상세에서 스킬 설명과 종류(패시브 · 액티브)를 볼 수 있어요. 같은 스킬도 카드 희귀도가 높을수록 세져요 (Common x${match.skillScale?.Common ?? 1} ~ Mythic x${match.skillScale?.Mythic ?? 1}).`,
        '패시브 스킬은 조건이 맞으면 저절로 켜져요. 예: Corner Three는 코너에서 3점, Catch & Shoot은 패스 직후 3점, Euro Step은 돌파 직후 레이업 · 덩크.',
        '스킬 보정은 확률 근거 패널에 보라색 ✦ 칩으로 나와요. 상대 수비수의 스킬(Defensive Anchor 등)은 "상대 ✦" 칩으로 내 확률을 깎아요.',
        '액티브 스킬은 경기당 횟수가 정해져 있고, 행동 버튼 아래 "스킬" 줄에서 직접 써요. 쓴 공격 동안만 켜지고 주사위나 행동 횟수를 쓰지 않아요.',
        '공격 스킬: Step-Back(공을 잡은 선수, 오픈 +1과 점프슛 UP) · The King(팀 전체 슛 UP). 수비 스킬: Lockdown(상대 공격이 시작될 때, 수비 작전을 고르기 전에 써서 상대 에이스 전담 마크).',
        '스킬이 힘을 보태면 코트에 ✦ 이름이 떠오르고, 기록에 [스킬 이름]이 붙어요. 상대 AI도 스킬을 써요.',
        'Mamba Mentality는 체력이 낮아도 집중력을 유지해서 피로 보정이 줄어요. The King은 코트 위 팀원 자신감도 올려 줘요 (클러치면 두 배).'
      ]
    },
    {
      title: '5. 시너지 · 팀 케미',
      lines: [
        '팀 케미: 같은 프랜차이즈(카드에 적힌 팀) 카드가 2~5명이면 케미 Lv1~4. 멤버의 패스 · 전술이 좋아지고, 같은 팀 동료에게 패스를 받아 던지는 슛이 잘 들어가요.',
        '시너지: 정해진 선수 조합(예: Splash Brothers = 커리 + 클레이)이나 조건(예: Twin Towers = PF · C 칸에 골밑 수비 85 이상 2명)이 맞으면 켜져요.',
        '팀 편성 화면 아래에 켜진 시너지와 "한 명만 더 있으면 켜지는 조합"이 나오고, 후보 목록에는 넣으면 켜지는 시너지가 ⚭로 표시돼요.',
        '경기에서는 확률 근거 패널에 청록색 ⚭ 칩으로 나오고, 상대 시너지도 내 확률을 깎을 수 있어요. 빠른 경기 화면에서 상대 팀 시너지를 미리 볼 수 있어요.',
        '시너지 효과는 카드 희귀도와 상관없이 같아요. 여러 시너지가 겹쳐도 한 행동에 붙는 합계는 공격 +3 · 상대 수비 -2까지예요 (넘으면 칩에 "상한"). 숫자는 data/synergies.json에 있어요.'
      ]
    },
    {
      title: '6. 체력 · 벤치 · 교체',
      lines: [
        `선수마다 체력이 ${match.stamina.start}에서 시작해요. 코트에 있으면 공격 한 번마다 조금씩, 공을 잡고 행동하면 더 지쳐요 (덩크 · 돌파가 가장 힘들어요).`,
        `체력 구간: ${match.stamina.tiers.map((t) => `${t.min}+ ${t.label}${t.penalty ? ` ${t.penalty}%` : ''}`).join(' · ')}. 지치면 슛 · 돌파 · 전술 확률이 내려가고, 지친 수비수를 상대하면 공격이 쉬워져요. STAMINA 능력치가 높은 선수는 덜 지치고 덜 흔들려요.`,
        '코트 위 선수 이름표 아래 막대가 체력이에요 (초록 → 노랑 → 주황 → 빨강). 확률 근거에는 주황색 칩으로 나와요.',
        `팀 편성에서 벤치(B1~B3)에 선수를 넣을 수 있어요. 코스트는 주전과 함께 계산돼요. 처음 시작하면 벤치 카드 3장(커리 · 톰프슨 · 던컨 신인 시절)을 받아요. 벤치 선수는 공격 한 번마다 +${match.stamina.benchRecoverPerPossession}씩 회복해요.`,
        '경기 중 "벤치 · 교체" 버튼으로 바꿔요. 공격 · 수비가 시작될 때(첫 행동 전)만 바꿀 수 있어요. 자동 교체를 켜 두면 지친 선수를 AI가 바꿔 주고, 쉬던 주전은 회복하면 다시 들어가요.',
        `쿼터가 끝나면 +${match.stamina.periodRecover}, 하프타임엔 +${match.stamina.halftimeRecover}, 작전 타임을 부르면 코트 위 선수가 +${match.stamina.timeoutRecover} 회복해요. 상대 팀도 벤치가 있어서 지치면 교체해요.`
      ]
    },
    {
      title: '7. 자신감 · 흐름 (Confidence · Momentum)',
      lines: [
        `자신감: 선수마다 ${match.mental.confidence.start}에서 시작해요. 넣으면 +${match.mental.confidence.gain.make}(3점 +${match.mental.confidence.gain.threeMake}), 놓치면 ${match.mental.confidence.gain.miss}, 공을 빼앗기면 ${match.mental.confidence.gain.turnover}. 어시스트 · 스틸 · 블록 · 공격 리바운드로도 올라가요.`,
        `자신감 구간: ${match.mental.confidence.tiers.map((t) => `${t.min}+ ${t.label}${t.bonus ? ` ${t.bonus > 0 ? '+' : ''}${t.bonus}%` : ''}`).join(' · ')}. 슛 · 돌파에 붙고(전술은 조금), 확률 근거에 노란 칩으로 나와요. 쿼터가 끝나면 조금씩 보통으로 돌아와요.`,
        `흐름 게이지: 득점(1점당 ${match.mental.momentum.pointGain}) · 스틸 · 수비 리바운드 · 블록 · 덩크 · 앤드원으로 쌓이고, 공격이 끝날 때마다 조금씩 식어요.`,
        `흐름 단계: ${match.mental.momentum.tiers.map((t) => `${t.at}+ ${t.label} +${t.bonus}%`).join(' · ')} (흐름을 가진 팀의 슛). 작전 타임을 부르면 상대 흐름이 ${Math.round(match.mental.momentum.timeoutKeep * 100)}%만 남아요. 상대 AI도 흐름이 넘어가면 작전 타임을 불러요.`
      ]
    },
    {
      title: '8. 클러치 · 성격 · Legacy',
      lines: [
        `클러치 타임: 4쿼터 마지막 ${match.flow.clutchPossessions}번의 공격 동안 점수 차가 ${match.flow.clutchMargin}점 이하이면 켜지고, 연장전은 항상 클러치예요. 스코어보드에 "클러치 타임!"이 떠요.`,
        `선수마다 클러치 수치(0~100)가 있어요. 클러치 타임에 공을 잡으면 (수치 - ${match.clutch.center}) × ${match.clutch.factor}만큼 슛 · 돌파가 바뀌어요. 높으면 강해지고 낮으면 흔들려요.`,
        `클러치 타임엔 피로 페널티를 수치 ÷ ${match.clutch.fatigueReliefDivisor}만큼 무시해요 (최대 ${Math.round(match.clutch.maxRelief * 100)}%, 완전히 없어지지는 않아요).`,
        `성격: ${Object.values(match.personality).filter((t) => t.label).map((t) => `${t.label}(${t.en}) ${t.desc}`).join(' / ')}.`,
        'Legacy(레전드 전용): 조던 GOAT · 코비 Mamba · 커리 Greatest Shooter · 르브론 The King · 매직 Showtime. 경기당 1번, 클러치 타임에만 쓸 수 있는 금색 ★ 버튼이에요. 세기는 카드 희귀도를 따라가요.',
        '카드 상세에서 선수의 클러치 수치 · 성격 · Legacy를 볼 수 있어요. 상대 레전드도 클러치 타임에 Legacy를 써요!'
      ]
    },
    {
      title: '9. 팀 공격 전략',
      lines: [
        `전략 버튼으로 팀 공격 전략을 골라요: ${Object.values(match.strategies.list).map((s) => `${s.label}(${s.desc})`).join(' / ')}.`,
        '전략은 관련 행동을 강하게, 맞지 않는 행동을 약하게 만들어요. 확률 근거에 보라색 "전략" 칩으로 보여요.',
        `바꿀 기회: 경기 시작 ${match.strategies.changes.start}번, 쿼터마다 +${match.strategies.changes.perPeriod}, 작전 타임마다 +${match.strategies.changes.perTimeout} (최대 ${match.strategies.changes.max}). 공격 · 수비가 시작될 때(첫 행동 전)만 바꿀 수 있어요.`,
        '상대 팀도 저마다 전략이 있어요 (경기 고르기 화면에 나와요). 4쿼터에 많이 지고 있으면 상대가 런앤건으로 몰아쳐요!'
      ]
    },
    {
      title: '10. 감독',
      lines: [
        '팀 편성 화면의 "감독" 칸을 눌러 감독을 골라요. 감독은 팀 전체나 특정 포지션(PG~C)을 강하게 해요.',
        `감독: ${Object.values(match.coaches ?? {}).map((c) => `${c.nameKo}(${c.style})`).join(' · ')}.`,
        '감독마다 주 전략이 있어요. 경기는 그 전략으로 시작하고, 주 전략을 쓰는 동안 전략의 좋은 효과가 1.5배가 돼요.',
        '확률 근거에 청록색 ◈ 칩으로 감독 효과가 보여요. 상대 팀에도 감독이 있어요!'
      ]
    },
    {
      title: '11. 상대 팀과 AI',
      lines: [
        '난이도가 높을수록 상대 선수 레벨이 높고, AI가 기대 득점이 높은 행동을 더 정확하게 골라요.',
        '팀마다 성향이 달라요: 고르게 공격 · 3점슛 위주 · 골밑 위주 · 에이스 위주.',
        '어려우면 "이번 공격 AI에게 맡기기"로 내 공격을 AI에게 맡길 수도 있어요.'
      ]
    },
    {
      title: '12. 보상과 성장',
      lines: [
        `이기면 난이도에 따라 ${rewards.coin['1'].win}~${rewards.coin['4'].win} Coin, 져도 ${rewards.coin['1'].loss}~${rewards.coin['4'].loss} Coin을 받아요. Shard도 함께 받아요.`,
        `팀마다 처음 이기면 첫 승 보너스 +${rewards.firstWinBonus.coin} Coin · +${rewards.firstWinBonus.shard} Shard!`,
        `경기에 나간 카드(교체로 뛴 벤치 선수 포함)는 경험치를 받아요 (승리 ${rewards.exp.win} · 패배 ${rewards.exp.loss}, MVP는 +${rewards.exp.mvpBonus}).`,
        '"같은 시드로 연습"은 같은 주사위로 다시 해 보는 연습 경기라 보상이 없어요. 경기 도중 그만두면 기록 · 보상이 없어요.'
      ]
    },
    {
      title: '13. 카드 모으기',
      lines: [
        '팩 상점에서 Coin으로 팩을 열어 카드를 모아요. 이미 가진 카드가 나오면 Shard와 중복 카드가 쌓여요.',
        '카드 상세에서 Shard로 훈련하고, 중복 카드로 한계 돌파를 하면 카드가 HOLO → PRISM → EX로 화려해져요.',
        '진짜 돈으로 사는 기능은 없어요. 모든 재화는 게임 안에서만 쓰여요.'
      ]
    }
  ];

  return el('main', { className: 'help' }, [
    el('header', { className: 'lineup__header' }, [
      back,
      el('h1', { className: 'lineup__title', text: '게임 방법' }),
      el('p', { className: 'lineup__hint', text: '팀을 짜고 → 경기에서 이기고 → 보상으로 카드를 모으고 키우는 게임이에요.' })
    ]),
    el('div', { className: 'help__body' }, sections.map((section) => el('section', { className: 'help__section' }, [
      el('h2', { className: 'help__title', text: section.title }),
      el('ul', { className: 'help__lines' }, section.lines.map((line) => el('li', { text: line })))
    ])))
  ]);
}
