/**
 * @module core/run/checks
 * The M1 skill check stand-in (docs/06 §4; M6 owns SkillCheckDef resolution):
 * 50% ± (skill + 2·attribute − difficulty)%, clamped to 5–95%.
 */
import type { RunSaveState, SkillCheckDef } from '../schema/index.ts';

export function stubCheckChance(run: RunSaveState, check: Pick<SkillCheckDef, 'skill' | 'attribute' | 'difficulty'>): number {
  const value =
    (check.skill ? run.character.skills[check.skill] : 0) + (check.attribute ? 2 * run.character.attributes[check.attribute] : 0);
  return Math.min(0.95, Math.max(0.05, 0.5 + (value - check.difficulty) / 100));
}
