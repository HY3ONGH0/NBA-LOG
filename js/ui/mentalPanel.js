// =========================================
// mentalPanel.js : 멘탈 화면 조각 (v1.4)
// - 스코어보드 흐름 게이지 (가운데 0, 왼쪽 = 내 팀, 오른쪽 = 상대)
// - 선수 자신감 표시
// =========================================
import { el } from './dom.js';
import { momentumValue, momentumTier, confidenceOf, confidenceTier } from '../engine/mental.js';

/** 흐름 게이지: 내 팀 쪽이면 왼쪽으로, 상대 쪽이면 오른쪽으로 채워진다. runText: 연속 득점(런) 표시 */
export function createMomentumGauge(match, rules, runText = '') {
  if (!rules.mental) return null;
  const value = momentumValue(match);
  const side = value >= 0 ? 'home' : 'away';
  const tier = momentumTier(match, rules, side);
  const width = Math.min(50, Math.abs(value) / 2);
  const label = [tier ? `${side === 'home' ? '내 팀' : '상대'} ${tier.label} +${tier.bonus}` : '흐름 팽팽', runText].filter(Boolean).join(' · ');
  return el('span', {
    className: `mgauge mgauge--${side}${tier ? ` mgauge--lv${tier.level}` : ''}`,
    attrs: { title: `흐름 게이지 ${Math.round(value)} (내 팀 +100 ~ 상대 -100). 득점 · 수비 성공으로 쌓이고, 작전 타임으로 꺾을 수 있어요.` }
  }, [
    el('span', { className: 'mgauge__track' }, [
      el('span', { className: 'mgauge__fill', attrs: { style: side === 'home' ? `right:50%;width:${width}%` : `left:50%;width:${width}%` } }),
      el('span', { className: 'mgauge__mid' })
    ]),
    el('span', { className: 'mgauge__label', text: label })
  ]);
}

/** 선수 자신감 한 줄 ("자신감 72 자신감") */
export function createConfidenceTag(match, rules, side, member) {
  if (!rules.mental) return null;
  const value = confidenceOf(match, rules, side, member);
  const tier = confidenceTier(rules, value);
  return el('span', {
    className: `handler__conf cf--${tier.tone}`,
    text: `자신감 ${Math.round(value)} ${tier.label}`,
    attrs: { title: '넣으면 오르고, 놓치거나 공을 빼앗기면 내려가요. 높으면 슛 · 돌파 확률 UP, 낮으면 DOWN.' }
  });
}
