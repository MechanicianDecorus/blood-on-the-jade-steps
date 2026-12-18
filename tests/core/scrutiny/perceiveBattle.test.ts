/**
 * M3 gate (docs/08): the Perception Firewall in battle (docs/01 §4.1, docs/05
 * §5.3). With Heart Demon ≥ 3 enemies may telegraph a phantom; the perceived
 * battle and the event stream carry only the shown face until the blow lands.
 * (The static scan that bans `.intent` in ui/engine/audio lives in
 * tests/architecture/boundaries.test.ts.)
 */
import { describe, expect, it } from 'vitest';
import { resolveOutcome } from '../../../src/core/combat/formulas';
import { applyEffects } from '../../../src/core/rules/effects';
import { reduce } from '../../../src/core/run/reduce';
import { perceiveRun } from '../../../src/core/scrutiny/perceive';
import { perceiveBattle } from '../../../src/core/scrutiny/perceiveBattle';
import { STANCES, type DomainEvent, type EncounterId, type GameCommand, type RunSaveState } from '../../../src/core/schema';
import { content, deepFreeze, draftOf, newRun } from '../../helpers/run';

/** Keys that hold hidden battle truth and must never appear in a perceived view. */
const HIDDEN_KEYS = new Set(['intent', 'aiStep', 'phantomsLeft', 'corrupted', 'rng', 'kit', 'rules', 'tempo']);

function keysOf(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) for (const v of value) keysOf(v, out);
  else if (value !== null && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      out.push(k);
      keysOf(v, out);
    }
  return out;
}

function haunted(seed: string, heartDemon: number, encounter: EncounterId): { run: RunSaveState; events: DomainEvent[] } {
  const d = draftOf(newRun({ seed }));
  d.character.afflictions.heartDemon = heartDemon;
  const r = applyEffects(deepFreeze(d), [{ kind: 'start_battle', encounter }], content);
  return { run: r.run, events: [...r.events] };
}

interface Tally {
  phantoms: number;
  checked: number;
}

/** Fights to the end with basic attacks, checking the firewall after every command. */
function fightChecked(seed: string, heartDemon: number, encounter: EncounterId, tally: Tally): void {
  let { run, events } = haunted(seed, heartDemon, encounter);
  for (let step = 0; step < 200 && run.battle; step++) {
    const battle = run.battle;
    const view = perceiveBattle(run, content);
    expect(view).not.toBeNull();
    expect(keysOf(view).filter((k) => HIDDEN_KEYS.has(k))).toEqual([]);
    expect(keysOf(perceiveRun(run, content)).filter((k) => HIDDEN_KEYS.has(k))).toEqual([]);
    for (const c of battle.combatants) {
      const pc = view!.combatants.find((x) => x.id === c.id)!;
      if (!c.declared) {
        expect(pc.telegraph).toBeNull();
        continue;
      }
      const shown = content.intents.get(c.declared.shown);
      expect(pc.telegraph).toMatchObject({ shown: shown.id, name: shown.name, class: shown.class, chargeLeft: c.declared.chargeLeft });
      if (c.declared.shown !== c.declared.intent) {
        tally.phantoms++;
        const truth = content.intents.get(c.declared.intent);
        const text = JSON.stringify(pc);
        expect(text).not.toContain(truth.id);
        expect(text).not.toContain(truth.telegraph);
        // The stance hints answer the shown class, not the true one.
        const hero = battle.combatants.find((x) => x.id === 'c.player')!;
        for (const s of STANCES) expect(pc.telegraph!.vsStance[s]).toBe(resolveOutcome(content, { ...hero, stance: s }, shown.class).outcome);
      }
      tally.checked++;
    }
    // Declarations in the event stream name only the shown face.
    for (const e of events) {
      if (e.type !== 'battle') continue;
      if (e.event.kind === 'intent_declared') expect(Object.keys(e.event).sort()).toEqual(['actor', 'kind', 'shown']);
    }
    const foe = view!.combatants.find((c) => c.side === 'enemies' && !c.defeated);
    const cmd: GameCommand = { type: 'battle', command: foe ? { kind: 'basic_attack', target: foe.id } : { kind: 'wait' } };
    const r = reduce(deepFreeze(run), cmd, content);
    run = r.run;
    events = [...r.events];
  }
}

describe('perceiveBattle', () => {
  it('is null outside battle', () => {
    expect(perceiveBattle(newRun(), content)).toBeNull();
    expect(perceiveRun(newRun(), content).battle).toBeNull();
  });

  it('Heart Demon below 3 never shows phantoms', () => {
    for (let i = 0; i < 20; i++) {
      const { run } = haunted(`calm-${i}`, 2, 'enc.boar_thicket');
      expect(run.battle?.phantomsLeft).toBe(0);
    }
  });

  it('Heart Demon ≥ 3: phantoms appear, and nothing perceived betrays them before they land', () => {
    const tally: Tally = { phantoms: 0, checked: 0 };
    for (let i = 0; i < 60; i++) fightChecked(`haunt-${i}`, 5, i % 2 ? 'enc.boar_thicket' : 'enc.foothill_ambush', tally);
    expect(tally.phantoms).toBeGreaterThan(5);
    expect(tally.checked).toBeGreaterThan(tally.phantoms);
  });

  it('a phantom is revealed only as it executes', () => {
    let revealed = 0;
    for (let i = 0; i < 40 && revealed === 0; i++) {
      let { run } = haunted(`reveal-${i}`, 5, 'enc.boar_thicket');
      for (let step = 0; step < 100 && run.battle; step++) {
        const r = reduce(deepFreeze(run), { type: 'battle', command: { kind: 'wait' } }, content);
        const battleEvents = r.events.flatMap((e) => (e.type === 'battle' ? [e.event] : []));
        const at = battleEvents.findIndex((e) => e.kind === 'phantom_revealed');
        const reveal = battleEvents[at];
        if (reveal?.kind === 'phantom_revealed') {
          revealed++;
          expect(battleEvents[at + 1]).toMatchObject({ kind: 'intent_executed', actor: reveal.actor });
        }
        run = r.run;
      }
    }
    expect(revealed).toBeGreaterThan(0);
  });
});
