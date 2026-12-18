/**
 * @module ui/combat/CommandPanel
 * The bottom command panel (docs/05 §2–§5, docs/08 M3): the disciple's HP, Qi
 * (with the toxicity-lost segment greyed) and Posture bars, Flow pips and
 * statuses; the four stances with their shift cost (Free, or 8 Qi and up),
 * their Counter-Art and how each would meet the telegraph aimed at you; the
 * held stance's techniques; basic attack, the belt, wait and flee; the target
 * and a concise log. Hovering an action previews the turn order.
 */
import { FLOW_MAX } from '../../core/combat/constants.ts';
import type { PerceivedBattle, PerceivedCombatant, PerceivedPlayerOptions } from '../../core/scrutiny/perceiveBattle.ts';
import type { BattleCommand, CombatantId, CounterOutcome, Stance } from '../../core/schema/index.ts';
import { STANCES } from '../../core/schema/index.ts';
import { INTENT_STYLE, STANCE_GLYPH } from '../../engine/battle/stage.ts';
import styles from './CommandPanel.module.css';

const STANCE_NAME: Readonly<Record<Stance, string>> = { sword: 'Sword', guard: 'Guard', evade: 'Evade', disrupt: 'Disrupt' };
const OUTCOME_LABEL: Readonly<Record<CounterOutcome, string>> = { counter: 'counters', mitigate: 'mitigates', neutral: 'neutral', exposed: 'exposed' };

export interface CommandPanelProps {
  readonly battle: PerceivedBattle;
  readonly target: CombatantId | null;
  onTarget(id: CombatantId): void;
  onPreview(key: string | null): void;
  onCommand(cmd: BattleCommand): void;
}

function Bar({ label, value, max, lost = 0, tone, testId }: { label: string; value: number; max: number; lost?: number; tone: string; testId: string }) {
  const total = Math.max(1, max + lost);
  return (
    <div className={styles.bar} data-testid={testId}>
      <span className={styles.barLabel}>{label}</span>
      <span className={styles.barTrack}>
        <span className={styles.barFill} style={{ width: `${(100 * Math.max(0, value)) / total}%`, background: tone }} />
        {lost > 0 ? <span className={styles.barLost} style={{ width: `${(100 * lost) / total}%` }} title="Lost to pill toxicity" /> : null}
      </span>
      <span className={styles.barValue}>
        {Math.round(value)}/{Math.round(max)}
      </span>
    </div>
  );
}

/** The telegraph most likely to land on you: aimed at you, soonest to fire. */
function threatOn(battle: PerceivedBattle, me: CombatantId): PerceivedCombatant | null {
  const order = new Map(battle.timeline.map((e, i) => [e.id, i]));
  const aimed = battle.combatants.filter((c) => !c.defeated && c.telegraph && c.telegraph.targets.includes(me));
  aimed.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  return aimed[0] ?? null;
}

function Stances({ player, threat, onCommand }: { player: PerceivedPlayerOptions; threat: PerceivedCombatant | null; onCommand(cmd: BattleCommand): void }) {
  const cost = player.freeShiftsLeft > 0 ? 'Free' : `${player.shiftCost} Qi`;
  return (
    <div className={styles.stances} role="group" aria-label="Stances">
      {STANCES.map((s) => {
        const held = s === player.stance;
        const counter = player.counters[s];
        const outcome = threat?.telegraph?.vsStance[s] ?? null;
        const answers = counter.answers.map((a) => INTENT_STYLE[a].glyph).join('');
        return (
          <button
            key={s}
            type="button"
            className={`${styles.stance} ${held ? styles.held : ''}`}
            disabled={!player.myTurn || held}
            onClick={() => onCommand({ kind: 'shift_stance', stance: s })}
            data-testid={`stance-${s}`}
            data-outcome={outcome ?? ''}
            title={`${STANCE_NAME[s]} stance · Counter-Art: ${counter.name}${counter.disabled ? ' (a fractured meridian blunts it to a mitigation)' : ''}`}
          >
            <span className={styles.stanceGlyph}>{STANCE_GLYPH[s]}</span>
            <span className={styles.stanceName}>{STANCE_NAME[s]}</span>
            <span className={styles.stanceCost}>{held ? 'held' : cost}</span>
            <span className={`${styles.counterArt} ${counter.disabled ? styles.counterOff : ''}`}>
              {counter.disabled ? '✕ ' : ''}
              {answers ? `${answers} ${counter.name}` : counter.name}
            </span>
            {outcome ? <span className={`${styles.outcome} ${styles[outcome]}`}>{OUTCOME_LABEL[outcome]}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function CommandPanel({ battle, target, onTarget, onPreview, onCommand }: CommandPanelProps) {
  const player = battle.player;
  const hero = battle.combatants.find((c) => c.kind === 'protagonist');
  if (!player || !hero) return null;
  const foes = battle.combatants.filter((c) => c.side === 'enemies' && !c.defeated);
  const chosen = foes.find((c) => c.id === target) ?? foes[0] ?? null;
  const targets = chosen ? [chosen.id] : [];
  const hover = (key: string | null) => () => onPreview(key);
  const threat = threatOn(battle, player.id);
  const techniques = player.techniques[player.stance];

  return (
    <section className={styles.panel} data-testid="command-panel" data-my-turn={player.myTurn ? '1' : '0'}>
      <div className={styles.vitals}>
        <div className={styles.heroName}>{hero.name}</div>
        <Bar label="HP" value={hero.hp} max={hero.stats.maxHp} tone="#c8463a" testId="bar-hp" />
        <Bar label="Qi" value={hero.qi} max={hero.stats.maxQi} lost={player.qiLostToToxicity} tone="#4aa3c8" testId="bar-qi" />
        <Bar label="Posture" value={hero.posture} max={hero.stats.maxPosture} tone="#d9b25a" testId="bar-posture" />
        <div className={styles.flow} title="Flow: chain generating elements for a damage bonus" data-testid="flow">
          <span className={styles.barLabel}>Flow</span>
          {Array.from({ length: FLOW_MAX }, (_, i) => (
            <span key={i} className={`${styles.pip} ${i < hero.flow ? styles.pipOn : ''}`} />
          ))}
          {hero.statuses.map((s) => (
            <span key={s.status} className={styles.status} title={`${s.status} · ${s.turns} turn${s.turns === 1 ? '' : 's'}`}>
              {s.status}
              {s.stacks > 1 ? ` ×${s.stacks}` : ''}
            </span>
          ))}
        </div>
      </div>

      <div className={styles.actions}>
        {threat?.telegraph ? (
          <div className={styles.threat} data-testid="threat">
            <span className={styles.threatGlyph} style={{ background: INTENT_STYLE[threat.telegraph.class].color }}>
              {INTENT_STYLE[threat.telegraph.class].glyph}
            </span>
            {threat.name} readies <b>{threat.telegraph.name}</b>
            {threat.telegraph.chargeLeft > 0 ? ` · ${threat.telegraph.chargeLeft} turn${threat.telegraph.chargeLeft === 1 ? '' : 's'} to charge` : ' · next turn'}
            {/* Telegraph text is a predicate written to follow the actor's name. */}
            <span className={styles.threatHint}>
              {threat.name.split(',')[0]} {threat.telegraph.telegraph}
            </span>
          </div>
        ) : null}
        <Stances player={player} threat={threat} onCommand={onCommand} />
        <div className={styles.row} role="group" aria-label="Techniques">
          {techniques.map((t) => (
            <button
              key={t.technique}
              type="button"
              className={styles.tech}
              disabled={!t.usable}
              title={t.reason ?? t.description}
              onMouseEnter={hover(t.technique)}
              onMouseLeave={hover(null)}
              onFocus={hover(t.technique)}
              onBlur={hover(null)}
              onClick={() => onCommand({ kind: 'technique', technique: t.technique, targets: t.target === 'single_enemy' ? targets : [] })}
              data-testid={`tech-${t.technique}`}
            >
              <span>{t.name}</span>
              <span className={styles.techMeta}>
                {t.qiCost > 0 ? `${t.qiCost} Qi` : 'no Qi'} · {t.element}
                {t.delayMult !== 1 ? ` · ${t.delayMult > 1 ? 'slow' : 'quick'}` : ''}
              </span>
            </button>
          ))}
          <button
            type="button"
            className={styles.tech}
            disabled={!player.myTurn || !chosen}
            onMouseEnter={hover('basic')}
            onMouseLeave={hover(null)}
            onClick={() => chosen && onCommand({ kind: 'basic_attack', target: chosen.id })}
            data-testid="basic-attack"
          >
            <span>Strike</span>
            <span className={styles.techMeta}>weapon · no Qi</span>
          </button>
        </div>
        <div className={styles.row}>
          {player.belt.map((b) => (
            <button
              key={b.item}
              type="button"
              className={styles.belt}
              disabled={!b.usable}
              title={b.reason ?? `Use ${b.name}`}
              onClick={() => onCommand({ kind: 'use_item', item: b.item, targets: b.target === 'single_enemy' ? targets : [] })}
              data-testid={`belt-${b.slot}`}
            >
              {b.kind === 'talisman' ? '符' : '丹'} {b.name}
            </button>
          ))}
          <button
            type="button"
            className={styles.ghost}
            disabled={!player.myTurn}
            onMouseEnter={hover('wait')}
            onMouseLeave={hover(null)}
            onClick={() => onCommand({ kind: 'wait' })}
            title="Act again sooner (0.6× delay) and recover 10% Qi"
            data-testid="wait"
          >
            Wait
          </button>
          <button
            type="button"
            className={styles.ghost}
            disabled={!player.myTurn || !battle.fleeable}
            onClick={() => onCommand({ kind: 'flee' })}
            title={battle.fleeable ? `${Math.round(player.fleeChance * 100)}% to get away` : 'There is no running from this'}
            data-testid="flee"
          >
            Flee {battle.fleeable ? `${Math.round(player.fleeChance * 100)}%` : ''}
          </button>
        </div>
        {foes.length > 1 ? (
          <div className={styles.row} role="radiogroup" aria-label="Target">
            <span className={styles.muted}>Target</span>
            {foes.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={f.id === chosen?.id}
                className={`${styles.chip} ${f.id === chosen?.id ? styles.chipOn : ''}`}
                onClick={() => onTarget(f.id)}
              >
                {f.name}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <ol className={styles.log} data-testid="battle-log" aria-live="polite">
        {battle.log.slice(-5).map((l, i) => (
          <li key={`${l.turn}:${i}`}>{l.text}</li>
        ))}
      </ol>
    </section>
  );
}
