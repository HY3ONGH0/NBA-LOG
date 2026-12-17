// =========================================
// probabilityPanel.js : "확률 근거" 패널 (v0.8)
// 버튼에 마우스를 올리거나 키보드로 고르면 그 행동의 확률이 어떻게 나왔는지 보여 준다.
// 표시 확률 = 판정 확률 (같은 계산 결과를 그대로 보여 줌)
// =========================================
import { el } from './dom.js';

/**
 * @param {object} option - probability.js의 행동 하나
 */
export function createBreakdown(option) {
  const chips = option.breakdown.map((item) => el('span', {
    className: `chip-b chip-b--${item.kind}${item.kind !== 'base' && item.value > 0 ? ' is-plus' : ''}${item.kind !== 'base' && item.value < 0 ? ' is-minus' : ''}`
  }, [
    item.kind === 'base' ? item.label : `${item.label} ${formatSigned(item.value)}`
  ]));

  return el('section', { className: 'breakdown', attrs: { 'aria-live': 'polite' } }, [
    el('div', { className: 'breakdown__head' }, [
      el('span', { className: 'breakdown__title', text: `${option.label} 확률 근거` }),
      el('span', { className: 'breakdown__hint', text: '표시 확률 = 판정 확률 · 주사위(0~99)가 확률보다 작으면 성공' })
    ]),
    el('div', { className: 'breakdown__chips' }, [
      ...chips,
      el('span', { className: 'breakdown__total', text: `보정 합계 ${formatSigned(option.modifierTotal)}` }),
      el('span', { className: 'breakdown__result pixel', text: option.disabled ? `— (${option.reason})` : `= ${option.prob}%` })
    ])
  ]);
}

function formatSigned(value) {
  const rounded = Math.round(value * 10) / 10;
  return rounded > 0 ? `+${rounded}` : String(rounded);
}
