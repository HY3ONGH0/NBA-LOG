// =========================================
// specialActions.js : 주사위 없는 선택 (DOM 접근 없음, 순수 함수)
// - 수비 작전 고르기 · 작전 타임 (v1.07) · 액티브 스킬 (v1.1) · 교체 (v1.3)
// match.js에서 나눠 왔다 (v1.3, 300줄 넘지 않게). 원래 경기 상태는 바꾸지 않고 새 상태를 돌려준다.
// =========================================
import { createRng, hashSeed } from '../core/rng.js';
import { applyFormation } from './movement.js';
import { addLog } from './matchClock.js';
import { schemeIds, applySchemeShift } from './defense.js';
import { canCallTimeout, applyTimeout, isClutch } from './flow.js';
import { applySkillUse } from './activeSkills.js';
import { recoverTimeout } from './stamina.js';
import { applySubstitution } from './bench.js';
import { cutMomentum, applySkillConfidence, applySkillMomentum } from './mental.js';
import { applyStrategy, refreshStrategyChanges, strategyList } from './strategy.js';

export const SPECIAL_IDS = ['defense', 'timeout', 'skill', 'sub', 'strategy'];

/**
 * @param {{ id:'defense'|'timeout'|'skill'|'sub'|'strategy', target:string, side?:string, slot?:string, bench?:number }} choice
 *   sub: target = 나갈 선수의 칸, bench = 들어올 벤치 선수 번호
 *   strategy: target = 전략 id, side = 바꾸는 팀 (v1.6)
 */
export function takeSpecial(match, choice, rules) {
  const next = cloneMatch(match);
  if (!next.spots || !Object.keys(next.spots).length) applyFormation(next, rules);
  const teamName = (side) => next.teams[side].nameKo ?? next.teams[side].name;
  if (choice.id === 'defense') {
    if (next.scheme || next.actionsUsed > 0 || !schemeIds(rules).includes(choice.target)) throw new Error(`수비 작전을 고를 수 없습니다: ${choice.target}`);
    next.scheme = choice.target;
    applySchemeShift(next, rules, createRng(hashSeed(next.seed, next.possessionNo, 'scheme')));
    if (choice.target !== 'basic') {
      const scheme = rules.defenseSchemes[choice.target];
      const defense = next.offense === 'home' ? 'away' : 'home';
      addLog(next, rules, `${teamName(defense)} 수비 작전: ${scheme.label}`, 'info', null, { kind: 'scheme', scheme: choice.target, label: scheme.label, defense });
    }
  } else if (choice.id === 'skill') {
    const used = applySkillUse(next, rules, choice.side, choice.slot, choice.target);
    const starText = used.star ? ` · ${next.teams[next.offense].roster[used.star].player.nameKo} 전담 마크` : '';
    // 팀 자신감 스킬 (v1.4, The King): 코트 위 팀원 자신감 UP
    const lifted = applySkillConfidence(next, rules, choice.side, choice.slot, used.skill, isClutch(next, rules));
    const pushed = applySkillMomentum(next, rules, choice.side, used.skill); // 흐름 (v1.5 Legacy)
    const liftText = (lifted ? ` · 팀원 자신감 +${lifted}` : '') + (pushed ? ` · 흐름 +${pushed}` : '');
    const title = used.skill.legacy ? `LEGACY 발동: ${used.skill.name}` : `스킬 발동: ${used.skill.name}`;
    addLog(next, rules, `${used.member.player.nameKo} ${title}!${starText}${liftText}`, 'info', null, { kind: 'skill', side: choice.side, actor: choice.slot, skill: used.skill.name, legacy: Boolean(used.skill.legacy), player: used.member.player.nameKo, star: used.star, starName: used.star ? next.teams[next.offense].roster[used.star].player.nameKo : null });
    next.choices.push({ id: 'skill', target: choice.target, side: choice.side, slot: choice.slot });
    return next;
  } else if (choice.id === 'strategy') {
    applyStrategy(next, rules, choice.side, choice.target);
    const strategy = strategyList(rules)[choice.target];
    addLog(next, rules, `${teamName(choice.side)} 전략 변경: ${strategy.label}`, 'info', null, { kind: 'strategy', side: choice.side, strategy: choice.target, label: strategy.label });
    next.choices.push({ id: 'strategy', target: choice.target, side: choice.side });
    return next;
  } else if (choice.id === 'sub') {
    const { out, in: incoming } = applySubstitution(next, rules, choice.side, choice.target, choice.bench);
    addLog(next, rules, `${teamName(choice.side)} 교체 (${choice.target}): ${out.player.nameKo} → ${incoming.player.nameKo}`, 'info', null, { kind: 'sub', side: choice.side, slot: choice.target, outName: out.player.nameKo, inName: incoming.player.nameKo });
    next.choices.push({ id: 'sub', target: choice.target, side: choice.side, bench: choice.bench });
    return next;
  } else {
    const side = choice.target;
    if (!canCallTimeout(next, rules, side)) throw new Error('작전 타임을 부를 수 없습니다');
    const broken = applyTimeout(next, rules, side);
    recoverTimeout(next, rules, side); // 작전 타임에 숨을 돌린다 (v1.3)
    const cut = cutMomentum(next, rules, side); // 상대 흐름을 꺾는다 (v1.4)
    refreshStrategyChanges(next, rules, [side], rules.strategies?.changes.perTimeout); // 작전 타임에 전략을 다시 짤 기회 (v1.6)
    const cutText = [broken ? `상대 ${broken}-0 런을 끊었어요` : '', cut ? `상대 흐름 -${cut}` : ''].filter(Boolean).join(' · ');
    addLog(next, rules, `${teamName(side)} 작전 타임!${cutText ? ` · ${cutText}` : ''}`, 'info', null, { kind: 'timeout', side, broken, cut });
  }
  next.choices.push({ id: choice.id, target: choice.target });
  return next;
}

/** 경기 상태 복사 (점수 · 기록 · 선택 목록은 새로, 나머지는 바꿀 때 새 객체로 갈아 끼운다) */
export function cloneMatch(match) {
  return {
    ...match,
    score: { ...match.score },
    box: { home: cloneBox(match.box.home), away: cloneBox(match.box.away) },
    log: [...match.log],
    choices: [...match.choices]
  };
}

function cloneBox(box) {
  const copy = {};
  for (const [slot, stat] of Object.entries(box)) copy[slot] = { ...stat };
  return copy;
}
