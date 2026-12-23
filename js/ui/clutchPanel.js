// =========================================
// clutchPanel.js : 클러치 · 성격 · Legacy 화면 조각 (v1.5)
// - 카드 상세: clutch 수치 막대, 성격 설명, Legacy 설명
// - 경기 화면 '공 가진 선수': 성격 꼬리표, 클러치 타임이면 clutch 수치
// 계산은 js/engine/clutch.js · personality.js가 하고, 여기서는 보여 주기만 한다.
// =========================================
import { el } from './dom.js';
import { traitsOf } from '../engine/personality.js';
import { clutchRatingOf } from '../engine/clutch.js';
import { isClutch } from '../engine/flow.js';

/** 카드 상세의 "클러치 · 성격 · Legacy" 칸 (선수마다 같다: 시즌과 상관없음) */
export function createCharacterInfo(card, player, data) {
  const rules = data.match;
  const member = { card, player };
  const rating = clutchRatingOf(member, rules);
  const legacy = rules.legacies?.[player.legacyId];
  const bonus = Math.round((rating - rules.clutch.center) * rules.clutch.factor * 10) / 10;
  return el('div', { className: 'character' }, [
    el('p', { className: 'character__clutch' }, [
      el('span', { className: 'character__label', text: '클러치' }),
      el('span', { className: 'character__bar' }, [el('span', { className: 'character__fill', attrs: { style: `width:${rating}%` } })]),
      el('b', { className: 'num', text: String(rating) }),
      el('span', { className: 'character__note', text: `클러치 타임 슛 · 돌파 ${bonus > 0 ? '+' : ''}${bonus}%, 피로 페널티 -${Math.round(Math.min(rules.clutch.maxRelief, rating / rules.clutch.fatigueReliefDivisor) * 100)}%` })
    ]),
    el('ul', { className: 'trait-list' }, traitsOf(member, rules).map((trait) => el('li', { className: 'trait' }, [
      el('b', { text: `${trait.label} (${trait.en})` }),
      el('span', { text: trait.desc })
    ]))),
    legacy
      ? el('div', { className: 'legacy-box' }, [
        el('p', { className: 'legacy-box__name', text: `★ LEGACY · ${legacy.name}` }),
        el('p', { className: 'legacy-box__desc', text: legacy.description }),
        el('p', { className: 'legacy-box__note', text: `경기당 1번 · 클러치 타임에만 · 세기 x${rules.skillScale?.[card.rarity] ?? 1} (${card.rarity})` })
      ])
      : null
  ].filter(Boolean));
}

/** 공 가진 선수 칸의 성격 꼬리표 (+ 클러치 타임이면 clutch 수치) */
export function createTraitTags(match, rules, side, slot) {
  const member = match.teams[side].roster[slot];
  const traits = traitsOf(member, rules);
  const clutch = isClutch(match, rules);
  if (!traits.length && !clutch) return null;
  return el('span', { className: 'trait-tags' }, [
    clutch ? el('span', { className: 'trait-tag trait-tag--clutch', text: `클러치 ${clutchRatingOf(member, rules)}`, attrs: { title: '클러치 타임: clutch 수치가 높을수록 슛 · 돌파가 강해지고 피로를 일부 잊어요' } }) : null,
    ...traits.map((trait) => el('span', { className: 'trait-tag', text: trait.label, attrs: { title: `${trait.en}: ${trait.desc}` } }))
  ].filter(Boolean));
}
