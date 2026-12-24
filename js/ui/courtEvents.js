// =========================================
// courtEvents.js : 경기 흐름 연출 (v1.07)
// 블록 · 앤드원 · 속공 · 작전 타임 · 수비 작전 · 버저비터 · 핫핸드 · 득점 후 관중 환호 · 스킬 (v1.1)
// courtAnimation.js가 만든 도구(kit)를 받아서 쓴다. 결과는 엔진이 이미 정했고, 여기서는 보여 주기만 한다.
// =========================================
import { el } from './dom.js';
import { playSound } from './sound.js';

const CHEERS = ['와아아!', '나이스!', '오오오!', '대박!'];

/**
 * @param {object} kit - courtAnimation.js의 그리기 도구
 */
export function createEvents(kit) {
  const { state, run, handOf, flyBall, banner, jump, who, floatText, rimPx } = kit;
  const toneFor = (side) => (side === 'home' ? 'good' : 'bad');

  /** 코트 테두리가 득점한 팀 색으로 번쩍 + 관중 함성 글자 (기다리지 않음) */
  function celebrateFlash(side, big) {
    if (state.skipping) return;
    const flash = el('span', { className: `fx-flash fx-flash--${side}`, attrs: { 'aria-hidden': 'true' } });
    state.court.append(flash);
    run(flash, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], big ? 900 : 600).then(() => flash.remove());
    if (!big) return;
    playSound('crowd');
    const rect = state.court.getBoundingClientRect();
    CHEERS.slice(0, 3).forEach((text, index) => {
      floatText(text, { x: rect.width * (0.12 + index * 0.16), y: rect.height * (0.3 + (index % 2) * 0.3) }, 'crowd');
    });
  }

  /** 슛이 들어간 뒤: 번쩍 · 관중 · 버저비터 · 핫핸드 */
  async function afterMade(entry, event) {
    const big = event.action === 'three' || event.action === 'dunk' || event.buzzer;
    celebrateFlash(entry.side, big);
    if (event.buzzer) {
      playSound('buzzer');
      await banner('버저비터!', `${who(entry.side)} · 쿼터 마지막 슛이 들어갔어요`, toneFor(entry.side), 1000);
    }
    if (event.hot) await banner('핫핸드!', `${who(entry.side)} · 연속 성공 중! 다음 슛 확률 UP`, 'hot', 750);
  }

  /** 리바운드 (v1.05에서 옮겨 옴) */
  async function playRebound(entry, event) {
    const from = state.ballAt ?? rimPx();
    const to = handOf(event.side, event.actor);
    await flyBall(from, to, 420, { height: 30, peakScale: 1.2 });
    await jump(event.side, event.actor);
    if (event.offensive) {
      await banner('공격 리바운드!', `${who(event.side)} · 골밑에서 한 번 더 기회`, event.side === 'home' ? 'good' : 'bad');
    } else {
      await banner('수비 리바운드', `${who(event.side)} 공 · 공수 교대`, event.side === 'home' ? 'good' : 'info');
    }
  }

  async function playBlock(entry, event) {
    playSound('block');
    const rim = rimPx();
    await jump(event.side, event.actor);
    const from = state.ballAt ?? rim;
    await flyBall(from, { x: from.x - 90, y: from.y + (entry.text.length % 2 ? -30 : 30) }, 320, { height: 10 });
    await banner('블록!', `${who(event.side)} 수비 · ${entry.text}`, toneFor(event.side), 800);
  }

  async function playAndOne(entry, event) {
    playSound('whistle');
    await banner('앤드원!', `파울을 얻었어요 · 자유투 ${event.success ? '성공 +1' : '실패'}`, event.success ? toneFor(entry.side) : 'miss', 850);
    if (event.success) {
      playSound('swish');
      floatText('+1', { x: rimPx().x - 20, y: rimPx().y - 20 }, toneFor(entry.side));
    }
  }

  async function playFastBreak(entry, event) {
    playSound('crowd');
    await jump(entry.side, event.actor);
    await banner('속공!', `${who(entry.side)} · 수비가 돌아오기 전에 달려요! (첫 행동 확률 UP)`, toneFor(entry.side), 850);
  }

  async function playTimeout(entry, event) {
    playSound('whistle');
    const cut = event.cut ? ` · 상대 흐름 -${event.cut}` : ''; // v1.4 흐름 게이지
    await banner('작전 타임', `${who(event.side)}${event.broken ? ` · 상대 ${event.broken}-0 런을 끊었어요` : ' · 숨을 고릅니다'}${cut}`, 'info', 900);
  }

  async function playScheme(entry, event) {
    await banner(`수비: ${event.label}`, `${who(event.defense)} 수비 작전`, event.defense === 'home' ? 'info' : 'miss', 750);
  }

  /** 전략 변경 (v1.6) */
  async function playStrategy(entry, event) {
    await banner(`전략: ${event.label}`, `${who(event.side)} 공격 전략을 바꿨어요`, event.side === 'home' ? 'info' : 'miss', 800);
  }

  /** 액티브 스킬 발동 · 기세 스킬 (v1.1) */
  async function playSkill(entry, event) {
    playSound('skill');
    const side = event.side ?? entry.side;
    await jump(side, event.actor);
    if (event.legacy) {
      // Legacy (v1.5): 레전드 전용 연출 — 금색 큰 배너
      floatText('LEGACY', { x: handOf(side, event.actor).x, y: handOf(side, event.actor).y - 34 }, 'legacy');
      await banner(`LEGACY · ${event.skill}`, `${who(side)} ${event.player} · 전설이 깨어난다!`, 'legacy', 1500);
      return;
    }
    const sub = event.passive ? entry.text.split('! ').slice(1).join('! ') : `${who(side)} ${event.player}${event.starName ? ` → ${event.starName} 전담 마크` : ' 발동!'}`;
    await banner(`✦ ${event.skill}`, sub, 'skill', event.passive ? 750 : 950);
  }

  /** 행동에 힘을 보탠 스킬 이름을 선수 머리 위에 띄운다 (기다리지 않음) */
  function showSkills(entry, event) {
    if (!event.skills?.length || state.skipping) return;
    playSound('skill');
    const at = handOf(event.kind === 'block' ? event.side : entry.side, event.actor);
    event.skills.forEach((name, index) => floatText(name, { x: at.x, y: at.y - 30 - index * 22 }, name.startsWith('⚭') ? 'synergy' : 'skill'));
  }

  return { afterMade, playRebound, playBlock, playAndOne, playFastBreak, playTimeout, playScheme, playStrategy, playSkill, showSkills };
}
