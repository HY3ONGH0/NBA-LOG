// =========================================
// courtMotion.js : 선수 움직임 · 전술 연출 (v1.06)
// courtAnimation.js가 만든 도구(kit)를 받아서 쓴다.
//  - relocate: 행동이 끝난 뒤 선수들이 새 자리(빈 곳)로 뛰어간다
//  - playDrive: 돌파
//  - playTactic: 픽앤롤 · 픽앤팝 · 오프볼 스크린 · 아이솔레이션 · 포스트업 · 백도어 컷
// 성공 여부와 새 자리는 엔진이 이미 정했다. 여기서는 보여 주기만 한다.
// =========================================
import { courtLayout, PAINT_SPOT } from './court.js';

const RELOCATE_MS = 520;

/**
 * @param {object} kit - courtAnimation.js의 그리기 도구
 */
export function createMotion(kit) {
  const { state, run, token, handOf, spotToPx, moveToken, flyBall, placeBall, ensureBall, banner, jump, who, other } = kit;

  /** 화면에 그려진 자리(left/top %) → 새 자리(%)까지 옮기는 애니메이션 */
  function slide(node, to) {
    if (!node) return Promise.resolve();
    const rect = state.court.getBoundingClientRect();
    const fromX = parseFloat(node.style.left);
    const fromY = parseFloat(node.style.top);
    const dx = ((to.x - fromX) / 100) * rect.width;
    const dy = ((to.y - fromY) / 100) * rect.height;
    const current = getComputedStyle(node).transform;
    const start = current && current !== 'none' ? current : 'translateX(-50%)';
    return run(node, [{ transform: start }, { transform: `translateX(-50%) translate(${dx}px, ${dy}px)` }], RELOCATE_MS, { easing: 'ease-in-out' });
  }

  /**
   * 행동이 끝난 뒤 선수 10명이 새 자리로 (공격이 이어질 때만)
   * @param {object} before - 이 단계를 시작할 때 그린 경기 상태
   * @param {object} after - 이 단계가 끝난 경기 상태
   */
  async function relocate(before, after, rules) {
    if (state.skipping || !after || !rules) return;
    if (after.finished || after.offense !== before.offense || after.possessionNo !== before.possessionNo) return;
    const layout = courtLayout(after, rules);
    const side = after.offense;
    const moves = [];
    for (const slot of Object.keys(layout.offense)) {
      moves.push(slide(token(side, slot), layout.offense[slot]));
      moves.push(slide(token(other(side), slot), layout.defense[slot]));
    }
    // 공도 공을 가진 선수를 따라간다
    const holder = token(side, after.ball);
    if (holder && state.ballAt) {
      const rect = state.court.getBoundingClientRect();
      const scale = holder.getBoundingClientRect().height / (holder.offsetHeight || 1);
      const spot = layout.offense[after.ball];
      const to = { x: (spot.x / 100) * rect.width, y: (spot.y / 100) * rect.height + holder.offsetHeight * scale * 0.35 };
      moves.push(flyBall(state.ballAt, to, RELOCATE_MS));
    }
    await Promise.all(moves);
  }

  /** 돌파: 수비를 제치고 골밑으로 (v1.05에서 옮겨 옴) */
  async function playDrive(entry, event) {
    placeBall(handOf(entry.side, event.actor));
    ensureBall().classList.add('fx-ball--hidden');
    const paint = spotToPx(PAINT_SPOT);
    if (event.success) {
      await Promise.all([
        moveToken(entry.side, event.actor, paint, 650),
        moveToken(other(entry.side), event.actor, { x: paint.x + 26, y: paint.y + 18 }, 700)
      ]);
      await banner('돌파 성공!', `${who(entry.side)} · 골밑 진입 → 레이업 · 덩크 가능`, 'good');
      return;
    }
    const start = handOf(entry.side, event.actor);
    const mid = { x: (start.x + paint.x) / 2, y: (start.y + paint.y) / 2 };
    await moveToken(entry.side, event.actor, mid, 380);
    ensureBall().classList.remove('fx-ball--hidden');
    await flyBall(handOf(entry.side, event.actor), handOf(other(entry.side), event.actor), 300, { height: 8 });
    await Promise.all([jump(other(entry.side), event.actor), banner('스틸!', `${who(entry.side)} 돌파 실패 · 공수 교대`, 'bad')]);
  }

  /** 스크린: 동료가 공 가진 선수의 수비수 옆으로 가서 길을 막는다 */
  function screen(side, actor, partner) {
    const defender = handOf(other(side), actor);
    return moveToken(side, partner, { x: defender.x + 14, y: defender.y + 10 }, 450);
  }

  async function playTactic(entry, event) {
    const side = entry.side;
    const { actor, partner, play, success } = event;

    if (play === 'pickAndRoll' || play === 'pickAndPop') {
      await screen(side, actor, partner);
      if (!success) await jump(other(side), actor);
    } else if (play === 'offBallScreen') {
      // 슈터가 스크린을 돌아 나온다 (골밑 쪽으로 갔다가 relocate에서 3점 라인으로)
      const start = handOf(side, partner);
      const paint = spotToPx(PAINT_SPOT);
      await moveToken(side, partner, { x: (start.x + paint.x) / 2, y: (start.y + paint.y) / 2 }, 420);
      if (!success) await jump(other(side), partner);
    } else if (play === 'isolation') {
      await jump(side, actor);
      if (!success) await jump(other(side), actor);
    } else if (play === 'postUp') {
      const from = handOf(side, actor);
      if (success) {
        await flyBall(from, handOf(side, partner), 380, { height: 10 });
      } else {
        await flyBall(from, handOf(other(side), partner), 360, { height: 8 });
        await jump(other(side), partner);
      }
    } else if (play === 'backdoorCut') {
      const paint = spotToPx(PAINT_SPOT);
      if (success) {
        await moveToken(side, partner, paint, 480);
        await flyBall(handOf(side, actor), handOf(side, partner), 360, { height: 10 });
      } else {
        await Promise.all([
          moveToken(side, partner, { x: paint.x - 30, y: paint.y }, 480),
          moveToken(other(side), partner, { x: paint.x - 18, y: paint.y + 12 }, 480)
        ]);
        await jump(other(side), partner);
      }
    }

    const title = success ? `${event.label} 성공!` : event.turnover ? `${event.label} 실패 · 턴오버` : `${event.label} 실패`;
    const tone = success ? 'info' : event.turnover ? 'bad' : 'miss';
    await banner(title, `${who(side)} · ${event.text ?? ''}`, tone, 850);
  }

  return { relocate, playTactic, playDrive };
}
