// =========================================
// growthPanel.js : 카드 상세 창 안의 "성장" 칸 (v0.65)
// 레벨 · 경험치 막대, 훈련 · 한계 돌파 · EX 각성 버튼
// =========================================
import { el } from './dom.js';
import { getState, trainCard, breakthroughCard, awakenCard } from '../core/state.js';
import { canTrain, canBreakthrough, canAwaken, getBreakthroughCost, getMaxLevel } from '../engine/growth.js';

/**
 * @param {object} card - 성장이 반영된 카드 (getEffectiveCard)
 * @param {object} data
 * @param {{text:string, tone:string}|null} message - 방금 한 일
 * @param {(result: {action:string, text:string, tone:string}) => void} onAction
 */
export function createGrowthPanel(card, data, message, onAction) {
  const { growth: rules } = data;
  if (!card.growth) {
    return el('section', { className: 'growth growth--locked' }, [
      el('h3', { className: 'card-detail__h', text: '성장' }),
      el('p', { className: 'growth__hint', text: '팩에서 이 카드를 얻으면 레벨을 올리고 한계 돌파할 수 있어요.' })
    ]);
  }

  const g = card.growth;
  const shard = getState().save.collection.shard;
  const atCap = g.level >= g.levelCap;
  const expPercent = atCap ? 100 : Math.round((g.exp / g.expToNext) * 100);
  const btCost = getBreakthroughCost(g, rules);

  const train = createAction('train', `훈련 · Shard ${rules.training.shardCost} → EXP +${rules.training.exp}`,
    canTrain(g, shard, rules), () => {
      const result = trainCard(card.cardId);
      return result.levelsGained ? `레벨 업! Lv.${g.level + result.levelsGained}` : `경험치 +${rules.training.exp}`;
    }, onAction);

  const breakthrough = createAction('breakthrough',
    btCost ? `한계 돌파 ${g.breakthrough + 1}단계 · 중복 ${btCost.dupes}장 + Shard ${btCost.shard}` : '한계 돌파 · 최대',
    canBreakthrough(g, shard, rules), () => {
      breakthroughCard(card.cardId);
      const next = g.breakthrough + 1;
      if (next === rules.potential.unlockAtBreakthrough) return `한계 돌파 ${next}단계! 잠재력이 열렸어요`;
      return `한계 돌파 ${next}단계! 레벨 상한 ${g.levelCap + rules.levelCapPerBreakthrough}`;
    }, onAction);

  const awaken = createAction('awaken', `EX 각성 · Shard ${rules.ex.shardCost}`,
    canAwaken(g, shard, rules), () => {
      awakenCard(card.cardId);
      return 'EX 각성 완료! 카드가 EX로 바뀌었어요';
    }, onAction);

  return el('section', { className: `growth growth--${g.stage.id}` }, [
    el('div', { className: 'growth__head' }, [
      el('h3', { className: 'card-detail__h', text: '성장' }),
      el('span', { className: `stage-tag stage-tag--${g.stage.id} pixel`, text: g.stage.label })
    ]),
    el('div', { className: 'growth__row' }, [
      el('span', { className: 'growth__level pixel', text: `LV ${g.level}` }),
      el('span', { className: 'growth__cap', text: `/ ${g.levelCap} (최대 ${getMaxLevel(rules)})` }),
      el('span', { className: 'growth__exp', text: atCap ? '레벨 상한' : `EXP ${g.exp} / ${g.expToNext}` })
    ]),
    el('div', {
      className: 'growth__bar',
      attrs: { role: 'progressbar', 'aria-label': '경험치', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': expPercent }
    }, [el('span', { className: 'growth__fill', attrs: { style: `width:${expPercent}%` } })]),
    el('div', { className: 'growth__row growth__row--info' }, [
      createPips(g.breakthrough, rules.maxBreakthrough),
      el('span', { text: `중복 ${g.dupes}장 · Shard ${shard.toLocaleString('ko-KR')}` }),
      el('span', { className: g.potentialOpen ? 'growth__potential is-open' : 'growth__potential', text: g.potentialOpen ? '잠재력 개방 ★' : `잠재력: 돌파 ${rules.potential.unlockAtBreakthrough}단계에 개방` })
    ]),
    el('div', { className: 'growth__actions' }, [train, breakthrough, awaken]),
    message ? el('p', { className: `growth__message growth__message--${message.tone}`, text: message.text, attrs: { role: 'status' } }) : null
  ].filter(Boolean));
}

function createAction(action, label, check, run, onAction) {
  const button = el('button', {
    className: `growth__button growth__button--${action}`,
    attrs: { type: 'button', disabled: !check.ok, 'data-action': action }
  }, [
    el('span', { text: label }),
    check.ok ? null : el('span', { className: 'growth__reason', text: check.reason })
  ].filter(Boolean));
  button.addEventListener('click', () => {
    const text = run();
    onAction({ action, text, tone: 'ok' });
  });
  return button;
}

/** 한계 돌파 단계 표시 (◆ 5칸) */
export function createPips(filled, total) {
  const pips = [];
  for (let i = 0; i < total; i += 1) {
    pips.push(el('span', { className: i < filled ? 'pip pip--on' : 'pip' }));
  }
  return el('span', { className: 'pips', attrs: { 'aria-label': `한계 돌파 ${filled} / ${total}`, role: 'img' } }, pips);
}
