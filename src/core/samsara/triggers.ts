/**
 * @module core/samsara/triggers
 * Which Dao Echoes a finished life earned (docs/06 §8.4–§8.5): pure
 * predicates over the final run, plus each Fate Tag's `echoOnRunEnd` and each
 * Qiyu's `echoOnDiscover` / `echoOnSuccess`. Moments a final run cannot show
 * are read from `run.deeds` (core/samsara/deeds.ts).
 *
 *   echo.toxic_communion      toxicity ≥ 90 at the end, or a toxic collapse killed the disciple
 *   echo.drowned_moon_glimpse the Moon-Drinking Pool was found      (qiyu echoOnDiscover)
 *   echo.heaven_struck        a breakthrough attempted in a thunderstorm   (deed)
 *   echo.ledger_sight         ended a Whistleblower                 (fate echoOnRunEnd)
 *   echo.cold_eyes            ended Ruthless                        (fate echoOnRunEnd)
 *   echo.rats_friend          befriended Ren Jiu                    (fate echoOnRunEnd)
 *   echo.ring_champion        10 formal spars won in the one life
 *   echo.cinnabar_memory      heavy metal revealed or swallowed     (deed)
 *   echo.azure_errata         a doctored Azure Cloud copy studied   (deed)
 *   echo.moon_inheritor       the Inheritance succeeded             (qiyu echoOnSuccess)
 *   echo.ambush_scars         died in an ambush                     (deed)
 *   echo.steps_remembered     climbed to step 99 of the Jade Steps
 */
import type { ContentDB, EchoId, RunSaveState } from '../schema/index.ts';

export const TOXIC_COMMUNION_AT = 90;
export const RING_CHAMPION_SPARS = 10;
export const STEPS_REMEMBERED_AT = 99;

type Trigger = (run: RunSaveState, content: ContentDB) => boolean;

/** The disciple's climb on Day 30: the live Assessment, or the verdict the run ended with. */
export function stepsClimbed(run: RunSaveState): number {
  const live = run.assessment?.candidates.find((c) => c.candidate === 'player')?.steps ?? null;
  const final = run.ended?.assessment?.entries.find((e) => e.candidate === 'player')?.steps ?? null;
  return Math.max(live ?? 0, final ?? 0);
}

/** Echoes whose trigger is a predicate over the run (the rest come from tags and Qiyu). */
export const ECHO_TRIGGERS: Readonly<Record<string, Trigger>> = {
  'echo.toxic_communion': (r) => r.character.afflictions.toxicity >= TOXIC_COMMUNION_AT || r.deeds.includes('toxic_death'),
  'echo.heaven_struck': (r) => r.deeds.includes('storm_breakthrough'),
  'echo.ring_champion': (r) => r.stats.sparsWon >= RING_CHAMPION_SPARS,
  'echo.cinnabar_memory': (r) => r.deeds.includes('cinnabar'),
  'echo.azure_errata': (r) => r.deeds.includes('azure_errata'),
  'echo.ambush_scars': (r) => r.deeds.includes('ambush_death'),
  'echo.steps_remembered': (r) => stepsClimbed(r) >= STEPS_REMEMBERED_AT,
};

/** Every echo this life earned, in catalogue order (whether or not the profile holds it already). */
export function earnedEchoes(run: RunSaveState, content: ContentDB): EchoId[] {
  const earned = new Set<EchoId>();
  for (const echo of content.echoes.all) if (ECHO_TRIGGERS[echo.id]?.(run, content)) earned.add(echo.id);
  for (const id of run.character.fateTags) {
    const echo = content.fateTags.find(id)?.echoOnRunEnd;
    if (echo) earned.add(echo);
  }
  for (const def of content.qiyu.all) {
    const status = run.world.qiyu[def.id] ?? 'dormant';
    if (status !== 'dormant' && def.echoOnDiscover) earned.add(def.echoOnDiscover);
    if (status === 'succeeded' && def.echoOnSuccess) earned.add(def.echoOnSuccess);
  }
  return content.echoes.all.map((e) => e.id).filter((id) => earned.has(id));
}
