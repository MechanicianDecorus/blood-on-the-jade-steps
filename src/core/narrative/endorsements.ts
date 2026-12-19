/**
 * @module core/narrative/endorsements
 * Assessment endorsements (docs/06 §5). Each official faction's leader endorses
 * ONE candidate (+100 at the verdict):
 *
 *   the disciple  if they asked the leader (dialogue sets `flag.endorsed_<faction>`)
 *                 and still stand at ≥ `endorsementStanding` with the faction
 *   the protégé   otherwise, unless that rival was exposed or expelled
 *
 * The Gutter Lantern never endorses. Finishing Ren Jiu's arc as his ally
 * (`fate.rats_friend`) adds his word for the disciple: one more endorsement.
 */
import type { ContentDB, Faction, FactionDef, FlagId, NpcId, RunSaveState } from '../schema/index.ts';

export const RATS_FRIEND = 'fate.rats_friend' as const;

export const endorsedFlag = (faction: Faction): FlagId => `flag.endorsed_${faction}`;

/** The disciple holds this leader's endorsement right now. */
export function endorsesPlayer(run: RunSaveState, content: ContentDB, f: FactionDef): boolean {
  return f.endorses && run.world.flags.includes(endorsedFlag(f.id)) && run.social.standing[f.id] >= content.assessment.endorsementStanding;
}

export function playerEndorsements(run: RunSaveState, content: ContentDB): number {
  const leaders = content.factions.all.filter((f) => endorsesPlayer(run, content, f)).length;
  return leaders + (run.character.fateTags.includes(RATS_FRIEND) ? 1 : 0);
}

export function rivalEndorsements(run: RunSaveState, content: ContentDB, rival: NpcId): number {
  const r = run.rivals[rival];
  if (!r || r.exposed || r.expelled) return 0;
  return content.factions.all.filter((f) => f.endorses && f.protege === rival && !endorsesPlayer(run, content, f)).length;
}
