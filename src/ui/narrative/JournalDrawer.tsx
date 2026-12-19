/**
 * @module ui/narrative/JournalDrawer
 * The Quest Journal and the Faction drawer (docs/06 §5–§6, docs/08 M6). It has three tabs:
 *   Quests    active threads with their giver, the current stage's journal
 *             entry and a deadline countdown, then the closed ones (kept,
 *             failed, or let go)
 *   Factions  standing on a −100..100 bar, the rank held and its perks, the
 *             next rank, and how far the leader's endorsement is
 *   Fate      the Fate Tags the month has pressed on the disciple
 * Everything comes from the perceived run (view.journal, view.factions,
 * character.fateTags); nothing here changes the run.
 */
import type { PerceivedFaction } from '../../core/scrutiny/perceive.ts';
import type { PerceivedQuest } from '../../core/scrutiny/perceiveNarrative.ts';
import type { FateTagId, NpcId } from '../../core/schema/index.ts';
import { usePerceivedRun } from '../bridge/selectors.ts';
import { usePanelStore, type JournalTab } from '../sect/panelStore.ts';
import { gameContent } from '../store.ts';
import styles from './Journal.module.css';

const TABS: readonly { readonly id: JournalTab; readonly label: string; readonly hanzi: string }[] = [
  { id: 'quests', label: 'Quests', hanzi: '志' },
  { id: 'factions', label: 'Factions', hanzi: '派' },
  { id: 'fate', label: 'Fate', hanzi: '命' },
];

const CLOSED_LABEL: Readonly<Record<string, string>> = { success: 'Kept', failure: 'Failed', neutral: 'Let go' };

/** "27 days left", "Last day", "Lapsed". */
export function countdown(q: PerceivedQuest, today: number): string | null {
  if (q.deadline === null) return null;
  if (q.daysLeft === null) return `Was due Day ${q.deadline}`;
  if (q.daysLeft <= 0) return q.deadline >= today ? 'Due today' : 'Lapsed';
  return `${q.daysLeft} ${q.daysLeft === 1 ? 'day' : 'days'} left · due Day ${q.deadline}`;
}

const giverName = (id: string | null): string | null => (id ? (gameContent.npcs.find(id as NpcId)?.name ?? null) : null);

function QuestCard({ q, today }: { q: PerceivedQuest; today: number }) {
  const due = countdown(q, today);
  const open = q.status === 'active';
  const urgent = open && q.daysLeft !== null && q.daysLeft <= 3;
  const from = giverName(q.giver);
  return (
    <article className={open ? styles.quest : `${styles.quest} ${styles.closed}`} data-testid="journal-quest" data-quest={q.id} data-status={q.status} data-stage={q.stage}>
      <header className={styles.questHead}>
        <strong>{q.name}</strong>
        {q.origin && <span className={styles.chip}>Origin</span>}
        {!open && <span className={`${styles.chip} ${styles[`st_${q.status}`] ?? ''}`}>{CLOSED_LABEL[q.status] ?? q.status}</span>}
      </header>
      {from && <div className={styles.from}>from {from}</div>}
      <p className={styles.entry} data-testid="journal-entry">
        {q.journal}
      </p>
      {open && due && (
        <div className={urgent ? `${styles.due} ${styles.urgent}` : styles.due} data-testid="journal-deadline">
          ⧗ {due}
        </div>
      )}
    </article>
  );
}

function Quests({ journal, today }: { journal: readonly PerceivedQuest[]; today: number }) {
  const active = journal.filter((q) => q.status === 'active');
  const closed = journal.filter((q) => q.status !== 'active' && q.status !== 'unstarted');
  return (
    <>
      <h3 className={styles.section}>Active · {active.length}</h3>
      {active.length === 0 && <p className={styles.empty}>No open threads. Someone on this mountain wants something; ask.</p>}
      {active.map((q) => (
        <QuestCard key={q.id} q={q} today={today} />
      ))}
      {closed.length > 0 && <h3 className={styles.section}>Closed · {closed.length}</h3>}
      {closed.map((q) => (
        <QuestCard key={q.id} q={q} today={today} />
      ))}
    </>
  );
}

/** Where the leader's word stands: "Endorsed", "Ask Steward Pang", "60 standing (50 to go)". */
export function endorsementLine(f: PerceivedFaction): string {
  if (!f.endorses) return `${f.leader} endorses no one.`;
  if (f.endorsed) return `${f.leader} will speak for you on Day 30.`;
  const gap = f.endorsementStanding - f.standing;
  if (f.asked) return `${f.leader}’s word has lapsed: ${gap} standing to win it back.`;
  if (gap <= 0) return `Standing enough: ask ${f.leader} for an endorsement.`;
  return `Endorsement at ${f.endorsementStanding} standing (${gap} to go).`;
}

function FactionRow({ f }: { f: PerceivedFaction }) {
  // The bar runs −100..100 with 0 in the middle.
  const left = 50 + Math.min(0, f.standing) / 2;
  const width = Math.abs(f.standing) / 2;
  const mark = 50 + f.endorsementStanding / 2;
  return (
    <article className={styles.faction} data-testid={`faction-${f.id}`} data-standing={f.standing}>
      <span className={styles.fHanzi} aria-hidden>
        {[...f.hanzi].map((c, i) => (
          <span key={i}>{c}</span>
        ))}
      </span>
      <div className={styles.fBody}>
        <header className={styles.questHead}>
          <strong>{f.name}</strong>
          <span className={styles.rank}>{f.rank ?? 'Unranked'}</span>
          <span className={f.standing < 0 ? `${styles.num} ${styles.neg}` : styles.num}>{f.standing > 0 ? `+${f.standing}` : f.standing}</span>
        </header>
        <div className={styles.bar} aria-label={`Standing ${f.standing} of 100`}>
          <span className={styles.zero} />
          {f.endorses && <span className={styles.mark} style={{ left: `${mark}%` }} title="Endorsement" />}
          <span className={f.standing < 0 ? `${styles.fill} ${styles.fillNeg}` : styles.fill} style={{ left: `${left}%`, width: `${width}%` }} />
        </div>
        <ul className={styles.perks}>
          {f.perks.length === 0 ? <li className={styles.muted}>No perks at this rank.</li> : f.perks.map((p) => <li key={p}>{p}</li>)}
        </ul>
        {f.next && (
          <div className={styles.muted}>
            Next: {f.next.title} at {f.next.atLeast}
          </div>
        )}
        <div className={f.endorsed ? `${styles.endorse} ${styles.endorsed}` : styles.endorse} data-testid="endorsement">
          {f.endorsed ? '✓ ' : ''}
          {endorsementLine(f)}
        </div>
      </div>
    </article>
  );
}

const POLARITY_LABEL: Readonly<Record<string, string>> = { virtuous: 'Virtuous', ruthless: 'Ruthless', scar: 'Scar', bond: 'Bond' };

function Fate({ tags, day }: { tags: readonly string[]; day: number }) {
  if (tags.length === 0) return <p className={styles.empty}>No fate has marked you yet.{day < 20 ? ' The month is young.' : ''}</p>;
  return (
    <>
      {tags.map((id) => {
        const def = gameContent.fateTags.find(id as FateTagId);
        return (
          <article key={id} className={styles.fate} data-testid="fate-tag" data-tag={id}>
            <header className={styles.questHead}>
              <strong>{def?.name ?? id}</strong>
              {def && <span className={`${styles.chip} ${styles[`pol_${def.polarity}`] ?? ''}`}>{POLARITY_LABEL[def.polarity]}</span>}
            </header>
            {def && <p className={styles.entry}>{def.description}</p>}
          </article>
        );
      })}
    </>
  );
}

export function JournalDrawer({ tab }: { tab: JournalTab }) {
  const view = usePerceivedRun();
  const open = usePanelStore((s) => s.open);
  const close = usePanelStore((s) => s.close);
  if (!view) return null;
  const active = view.journal.filter((q) => q.status === 'active').length;
  return (
    <section className={styles.drawer} data-testid="journal" data-tab={tab}>
      <header className={styles.head}>
        <span className={styles.hanzi}>录</span>
        <span className={styles.name}>Journal</span>
        <button type="button" className={styles.close} onClick={close} aria-label="Close the journal">
          ✕
        </button>
      </header>
      <nav className={styles.tabs} role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === tab}
            className={t.id === tab ? `${styles.tab} ${styles.tabOn}` : styles.tab}
            onClick={() => open({ kind: 'journal', tab: t.id })}
            data-testid={`journal-tab-${t.id}`}
          >
            <span className={styles.tabHanzi}>{t.hanzi}</span> {t.label}
            {t.id === 'quests' && active > 0 && <span className={styles.count}>{active}</span>}
            {t.id === 'fate' && view.character.fateTags.length > 0 && <span className={styles.count}>{view.character.fateTags.length}</span>}
          </button>
        ))}
      </nav>
      <div className={styles.body}>
        {tab === 'quests' && <Quests journal={view.journal} today={view.calendar.day} />}
        {tab === 'factions' && view.factions.map((f) => <FactionRow key={f.id} f={f} />)}
        {tab === 'fate' && <Fate tags={view.character.fateTags} day={view.calendar.day} />}
      </div>
    </section>
  );
}
