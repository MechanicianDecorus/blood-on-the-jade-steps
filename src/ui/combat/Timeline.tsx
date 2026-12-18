/**
 * @module ui/combat/Timeline
 * The initiative timeline (docs/05 §2): whoever acts now, then the next turns
 * in `nextActAt` order. Hovering an action swaps in that action's preview, so
 * the player sees where a slow technique or a wait would put them; their own
 * token is marked where it would land.
 */
import type { TimelineEntry } from '../../core/combat/timeline.ts';
import type { PerceivedBattle } from '../../core/scrutiny/perceiveBattle.ts';
import type { CombatantId } from '../../core/schema/index.ts';
import { INTENT_STYLE } from '../../engine/battle/stage.ts';
import styles from './BattleHud.module.css';

export interface TimelineProps {
  readonly battle: PerceivedBattle;
  /** A key of `battle.previews` while an action is hovered. */
  readonly preview: string | null;
}

export function Timeline({ battle, preview }: TimelineProps) {
  const byId = new Map(battle.combatants.map((c) => [c.id, c]));
  const entries: readonly TimelineEntry[] = (preview ? battle.previews[preview] : undefined) ?? battle.timeline;
  const me = battle.player?.id ?? null;
  const token = (id: CombatantId, key: string, now: boolean) => {
    const c = byId.get(id);
    if (!c) return null;
    const style = c.telegraph ? INTENT_STYLE[c.telegraph.class] : null;
    const moved = preview !== null && id === me && !now;
    return (
      <li
        key={key}
        className={`${styles.token} ${c.side === 'enemies' ? styles.foe : styles.friend} ${now ? styles.now : ''} ${moved ? styles.moved : ''}`}
        title={`${c.name}${style && c.telegraph ? ` · ${c.telegraph.name}` : ''}`}
        data-id={id}
      >
        <span className={styles.tokenGlyph}>{c.kind === 'protagonist' ? '我' : c.name.slice(0, 1)}</span>
        {style ? <span className={styles.tokenIntent} style={{ background: style.color }}>{style.glyph}</span> : null}
      </li>
    );
  };
  return (
    <ol className={styles.timeline} data-testid="timeline" data-preview={preview ?? ''} aria-label="Turn order">
      {battle.active ? token(battle.active, 'now', true) : null}
      <li className={styles.timelineRule} aria-hidden />
      {entries.map((e, i) => token(e.id, `${e.id}:${i}`, false))}
    </ol>
  );
}
