/**
 * The twelve Dao Echo triggers (docs/06 §8.4, docs/08 M7 gate): each one fires
 * on its deed and stays quiet without it. Deeds are recorded where they happen
 * (core/samsara/deeds.ts), so the deed sites are driven through the reducer or
 * the effect pipeline, never written by hand where a real path exists.
 */
import { describe, expect, it } from 'vitest';
import { FLAW_HEAVY_METAL, FLAW_INVERTED_MERIDIAN } from '../../../src/data/flaws';
import { applyEffects } from '../../../src/core/rules/effects';
import { reduce } from '../../../src/core/run/reduce';
import { ECHO_TRIGGERS, earnedEchoes, RING_CHAMPION_SPARS, stepsClimbed } from '../../../src/core/samsara/triggers';
import type { DomainEvent, EchoId, GameCommand, RunSaveState } from '../../../src/core/schema';
import { content, deepFreeze, frozenRun, newRun } from '../../helpers/run';

const echoesOf = (run: RunSaveState): EchoId[] => earnedEchoes(run, content);
const earns = (run: RunSaveState, echo: string) => expect(echoesOf(run)).toContain(echo);
const misses = (run: RunSaveState, echo: string) => expect(echoesOf(run)).not.toContain(echo);

/** Drive the battle with basic attacks (or waits) until it ends, after arranging it. */
function fightOut(run: RunSaveState, arrange: (d: RunSaveState) => void): { run: RunSaveState; events: DomainEvent[] } {
  const draft = structuredClone(run);
  arrange(draft);
  let cur = deepFreeze(draft);
  const events: DomainEvent[] = [];
  for (let i = 0; i < 300 && cur.battle; i++) {
    const foe = cur.battle.combatants.find((c) => c.side === 'enemies' && c.hp > 0);
    const cmd: GameCommand = { type: 'battle', command: foe ? { kind: 'basic_attack', target: foe.id } : { kind: 'wait' } };
    let r = reduce(cur, cmd, content);
    if (r.events[0]?.type === 'denied') r = reduce(cur, { type: 'battle', command: { kind: 'wait' } }, content);
    events.push(...r.events);
    cur = deepFreeze(r.run);
  }
  return { run: cur, events };
}

const BREAKTHROUGH: GameCommand = {
  type: 'commit_activity',
  params: { activity: 'cultivate', minigame: 'meridian_circulation', tier: 1, purpose: 'breakthrough' },
};

describe('a quiet life earns nothing', () => {
  it('a fresh run, rested to the end, earns no echo', () => {
    expect(echoesOf(newRun())).toEqual([]);
    const ended = frozenRun((d) => void (d.ended = { kind: 'abandoned', slot: 0, cause: 'test', assessment: null }));
    expect(echoesOf(ended)).toEqual([]);
  });

  it('every predicate echo exists in the catalogue; the rest come from tags and the Qiyu', () => {
    for (const id of Object.keys(ECHO_TRIGGERS)) expect(content.echoes.find(id as EchoId)).toBeDefined();
    const fromTags = content.fateTags.all.flatMap((t) => (t.echoOnRunEnd ? [t.echoOnRunEnd] : []));
    const fromQiyu = content.qiyu.all.flatMap((q) => [q.echoOnDiscover, q.echoOnSuccess]);
    const covered = new Set([...Object.keys(ECHO_TRIGGERS), ...fromTags, ...fromQiyu]);
    expect([...covered].sort()).toEqual(content.echoes.all.map((e) => e.id).sort());
    expect(content.echoes.all).toHaveLength(12);
  });
});

describe('echo.toxic_communion: toxicity ≥ 90 at the end, or death by it', () => {
  it('fires at 90, not at 89', () => {
    earns(frozenRun((d) => void (d.character.afflictions.toxicity = 90)), 'echo.toxic_communion');
    misses(frozenRun((d) => void (d.character.afflictions.toxicity = 89)), 'echo.toxic_communion');
  });

  it('a toxic collapse that kills records the deed (the collapse itself resets toxicity to 80)', () => {
    const run = frozenRun((d) => {
      d.character.afflictions.toxicity = 95;
      d.character.afflictions.qiDeviation = 3;
    });
    const { run: dead } = applyEffects(run, [{ kind: 'setback', setback: 'pill_toxicity', amount: 10, cause: 'test' }], content);
    expect(dead.ended).toMatchObject({ kind: 'crippled' });
    expect(dead.character.afflictions.toxicity).toBe(80);
    expect(dead.deeds).toEqual(['toxic_death']);
    earns(dead, 'echo.toxic_communion');
    // A collapse survived is no deed.
    const lived = applyEffects(frozenRun((d) => void (d.character.afflictions.toxicity = 95)), [{ kind: 'setback', setback: 'pill_toxicity', amount: 10, cause: 'test' }], content);
    expect(lived.run.deeds).toEqual([]);
    misses(lived.run, 'echo.toxic_communion');
  });
});

describe('echo.drowned_moon_glimpse and echo.moon_inheritor (the Qiyu)', () => {
  const at = (status: 'dormant' | 'triggered' | 'failed' | 'succeeded') => frozenRun((d) => void (d.world.qiyu['qiyu.drowned_moon'] = status));
  it('finding the pool is enough for the glimpse, failing or not; only success inherits', () => {
    expect(echoesOf(at('dormant'))).toEqual([]);
    expect(echoesOf(at('triggered'))).toEqual(['echo.drowned_moon_glimpse']);
    expect(echoesOf(at('failed'))).toEqual(['echo.drowned_moon_glimpse']);
    expect(echoesOf(at('succeeded'))).toEqual(['echo.drowned_moon_glimpse', 'echo.moon_inheritor']);
  });
});

describe('echo.heaven_struck: a breakthrough attempted in a thunderstorm', () => {
  const bottleneck = (weather: 'thunderstorm' | 'clear') =>
    frozenRun((d) => {
      d.character.cultivation.layer = 3;
      d.character.cultivation.atBottleneck = true;
      d.character.cultivation.progress = 220;
      d.calendar.weather[0] = weather;
    });
  it('the attempt itself is the deed; a clear day is not', () => {
    const storm = reduce(bottleneck('thunderstorm'), BREAKTHROUGH, content).run;
    expect(storm.pending).toMatchObject({ minigame: 'meridian_circulation' });
    expect(storm.deeds).toEqual(['storm_breakthrough']);
    earns(storm, 'echo.heaven_struck');
    const clear = reduce(bottleneck('clear'), BREAKTHROUGH, content).run;
    expect(clear.deeds).toEqual([]);
    misses(clear, 'echo.heaven_struck');
  });

  it('a refused attempt is no deed', () => {
    const run = frozenRun((d) => void (d.calendar.weather[0] = 'thunderstorm'));
    const r = reduce(run, BREAKTHROUGH, content);
    expect(r.events[0]).toMatchObject({ type: 'denied' });
    expect(r.run.deeds).toEqual([]);
  });
});

describe('echoes from Fate tags (ledger_sight, cold_eyes, rats_friend)', () => {
  it.each([
    ['fate.whistleblower', 'echo.ledger_sight'],
    ['fate.ruthless', 'echo.cold_eyes'],
    ['fate.rats_friend', 'echo.rats_friend'],
  ] as const)('%s ends a life with %s', (tag, echo) => {
    const run = frozenRun((d) => void d.character.fateTags.push(tag));
    expect(echoesOf(run)).toEqual([echo]);
  });

  it('tags without an echo give none', () => {
    const run = frozenRun((d) => void d.character.fateTags.push('fate.merciful', 'fate.ledger_buyer', 'fate.oathbreaker'));
    expect(echoesOf(run)).toEqual([]);
  });
});

describe('echo.ring_champion: 10 formal spars won', () => {
  it('fires at 10, not at 9', () => {
    expect(RING_CHAMPION_SPARS).toBe(10);
    earns(frozenRun((d) => void (d.stats.sparsWon = 10)), 'echo.ring_champion');
    misses(frozenRun((d) => void (d.stats.sparsWon = 9)), 'echo.ring_champion');
  });

  it('a formal spar won counts; a lost one does not', () => {
    const spar = reduce(newRun(), { type: 'commit_activity', params: { activity: 'formal_spar', opponent: 'npc.zhao_tiehan' } }, content).run;
    const won = fightOut(spar, (d) => {
      for (const c of d.battle?.combatants ?? []) if (c.side === 'enemies') c.hp = 1;
    });
    expect(won.events).toContainEqual({ type: 'battle_ended', outcome: 'victory' });
    expect(won.run.stats.sparsWon).toBe(1);
    const lost = fightOut(spar, (d) => {
      for (const c of d.battle?.combatants ?? []) if (c.side === 'allies') c.hp = 1;
      for (const c of d.battle?.combatants ?? []) if (c.side === 'enemies') c.stats = { ...c.stats, attack: 999, qiAttack: 999 };
    });
    expect(lost.events).toContainEqual({ type: 'battle_ended', outcome: 'defeat' });
    expect(lost.run.stats.sparsWon).toBe(0);
  });
});

describe('echo.cinnabar_memory: heavy metal detected or swallowed', () => {
  const withPill = () =>
    applyEffects(newRun(), [{ kind: 'give_item', item: 'item.pill_qi_gathering', qty: 1, source: 'black_market', flaws: [FLAW_HEAVY_METAL] }], content).run;

  it('a reveal of heavy metal is the deed', () => {
    const run = withPill();
    const pill = run.inventory.items.find((i) => i.flaws.length > 0);
    expect(pill).toBeDefined();
    const { run: after } = applyEffects(run, [{ kind: 'reveal_flaw', item: pill!.id, flaw: 'heavy_metal' }], content);
    expect(after.deeds).toEqual(['cinnabar']);
    earns(after, 'echo.cinnabar_memory');
    misses(run, 'echo.cinnabar_memory');
  });

  it('swallowing a cinnabar-laced pill is the deed too', () => {
    const run = withPill();
    const pill = run.inventory.items.find((i) => i.flaws.length > 0)!;
    const r = reduce(deepFreeze(run), { type: 'use_item', item: pill.id }, content);
    expect(r.events[0]?.type).not.toBe('denied');
    expect(r.run.deeds).toContain('cinnabar');
    earns(r.run, 'echo.cinnabar_memory');
  });
});

describe('echo.azure_errata: a doctored Azure Cloud copy studied', () => {
  const study = (flawed: boolean) => {
    const given = applyEffects(
      newRun(),
      [{ kind: 'give_item', item: 'item.manual_azure_cloud', qty: 1, source: 'black_market', flaws: flawed ? [FLAW_INVERTED_MERIDIAN] : [] }],
      content,
    ).run;
    const copy = [...given.inventory.items].reverse().find((i) => i.def === 'item.manual_azure_cloud')!;
    const started = reduce(deepFreeze(given), { type: 'commit_activity', params: { activity: 'study_scripture', manual: 'manual.azure_cloud_breathing', copy: copy.id } }, content);
    expect(started.run.pending).toMatchObject({ minigame: 'scripture_study' });
    expect(started.run.deeds).toEqual([]); // the deed is the reading, not the opening
    return reduce(started.run, { type: 'resolve_minigame', inputs: [], endTick: 0 }, content).run;
  };
  it('the doctored copy is remembered; an honest one is not', () => {
    const doctored = study(true);
    expect(doctored.deeds).toEqual(['azure_errata']);
    earns(doctored, 'echo.azure_errata');
    const honest = study(false);
    expect(honest.deeds).toEqual([]);
    misses(honest, 'echo.azure_errata');
  });
});

describe('echo.ambush_scars: died in an ambush', () => {
  const ambushed = () => applyEffects(newRun(), [{ kind: 'start_battle', encounter: 'enc.foothill_ambush' }], content).run;
  it('a lethal ambush lost is the deed', () => {
    const lost = fightOut(ambushed(), (d) => {
      for (const c of d.battle?.combatants ?? []) if (c.side === 'allies') c.hp = 1;
      for (const c of d.battle?.combatants ?? []) if (c.side === 'enemies') c.stats = { ...c.stats, attack: 999, qiAttack: 999 };
    });
    expect(lost.run.ended).toMatchObject({ kind: 'killed' });
    expect(lost.run.deeds).toEqual(['ambush_death']);
    earns(lost.run, 'echo.ambush_scars');
  });

  it('an ambush survived, or a death elsewhere, is not', () => {
    const won = fightOut(ambushed(), (d) => {
      for (const c of d.battle?.combatants ?? []) if (c.side === 'enemies') c.hp = 1;
    });
    expect(won.run.ended).toBeNull();
    misses(won.run, 'echo.ambush_scars');
    const beast = applyEffects(newRun(), [{ kind: 'start_battle', encounter: 'enc.boar_thicket' }], content).run;
    const gored = fightOut(beast, (d) => {
      for (const c of d.battle?.combatants ?? []) if (c.side === 'allies') c.hp = 1;
      for (const c of d.battle?.combatants ?? []) if (c.side === 'enemies') c.stats = { ...c.stats, attack: 999, qiAttack: 999 };
    });
    expect(gored.run.ended).toMatchObject({ kind: 'killed' });
    misses(gored.run, 'echo.ambush_scars');
  });
});

describe('echo.steps_remembered: step 99 of the Jade Steps', () => {
  const climbed = (steps: number) =>
    frozenRun((d) => {
      d.ended = {
        kind: 'missed_cutoff',
        slot: 117,
        cause: 'test',
        assessment: {
          entries: [{ candidate: 'player', merit: 0, steps, duelWins: 0, layer: 5, endorsements: 0, foundationAdjust: 0, eligible: true, disqualified: false, score: 0 }],
          promoted: [],
          playerRank: 4,
        },
      };
    });
  it('fires at 99, not at 98', () => {
    expect(stepsClimbed(climbed(99))).toBe(99);
    earns(climbed(99), 'echo.steps_remembered');
    misses(climbed(98), 'echo.steps_remembered');
  });
});

describe('earnedEchoes', () => {
  it('lists everything earned at once, in catalogue order, without duplicates', () => {
    const run = frozenRun((d) => {
      d.character.afflictions.toxicity = 95;
      d.character.fateTags.push('fate.rats_friend', 'fate.ruthless', 'fate.whistleblower');
      d.world.qiyu['qiyu.drowned_moon'] = 'succeeded';
      d.stats.sparsWon = 12;
      d.deeds.push('storm_breakthrough', 'cinnabar', 'azure_errata', 'ambush_death', 'toxic_death');
      d.ended = {
        kind: 'killed',
        slot: 117,
        cause: 'test',
        assessment: { entries: [{ candidate: 'player', merit: 0, steps: 99, duelWins: 0, layer: 5, endorsements: 0, foundationAdjust: 0, eligible: true, disqualified: false, score: 0 }], promoted: [], playerRank: 1 },
      };
    });
    expect(echoesOf(run)).toEqual(content.echoes.all.map((e) => e.id));
  });
});
