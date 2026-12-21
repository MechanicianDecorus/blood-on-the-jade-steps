/**
 * @module ui/DioramaHud
 * The free-roam HUD (docs/08 M2, docs/02 §7): a zone plaque with the day, slot,
 * moon and weather; the examine toast; the rest control that advances the
 * slot (⧗); sound; a fold-out of the M1 activity panel; and the black fade
 * that covers a zone change. Since M6 a conversation (ui/narrative) hides the
 * dock and swaps the key hint, and journal entries and Fate Tags toast. Since M7 the Drowned Moon's kneel prompt sits
 * over the dock, the found pool toasts, and an ended life leads to the Wheel. The ink labels themselves live in the engine
 * overlay. Reads the perceived run only; writes only through `dispatch`.
 */
import { useEffect } from 'react';
import { describeSlot } from '../core/calendar/time.ts';
import type { DomainEvent, GameCommand, Weather } from '../core/schema/index.ts';
import styles from './App.module.css';
import { usePerceivedRun } from './bridge/selectors.ts';
import { RunPanel } from './RunPanel.tsx';
import { DialogueBox } from './narrative/DialogueBox.tsx';
import { QiyuPrompt } from './qiyu/QiyuPrompt.tsx';
import { SectOverlay } from './sect/SectOverlay.tsx';
import { toggleMute, useSettingsStore } from './settings/settingsStore.ts';
import { gameContent, gameStore, useAppStore } from './store.ts';
import { examineAhead } from './useDioramaControls.ts';

export const MOON_LABEL: Readonly<Record<string, string>> = {
  new: 'New Moon',
  waxing_crescent: 'Waxing Crescent',
  first_quarter: 'First Quarter',
  waxing_gibbous: 'Waxing Gibbous',
  full: 'Full Moon',
  waning_gibbous: 'Waning Gibbous',
  last_quarter: 'Last Quarter',
  waning_crescent: 'Waning Crescent',
};

const WEATHER_LABEL: Readonly<Record<Weather, string>> = {
  clear: 'Clear',
  overcast: 'Overcast',
  mist: 'Mist',
  drizzle: 'Drizzle',
  thunderstorm: 'Thunderstorm',
};

const TOAST_MS = 3600;
const WALK_HINT = 'WASD / arrows walk · E or Space examine or speak · J journal · M sound · click a label or a name · Esc closes';
const TALK_HINT = '1–9 or click to answer · Esc walks away';
const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };

/** Examines, refusals, a turned journal page and a Fate Tag become the toast. */
export function toastFor(e: DomainEvent): { title: string; text: string; seal: boolean } | null {
  if (e.type === 'examined') return { title: e.name, text: e.available ? e.text : `${e.text} (not now)`, seal: e.consumesSlot };
  if (e.type === 'denied') return { title: '', text: e.reason, seal: false };
  if (e.type === 'qiyu_triggered') {
    const name = gameContent.qiyu.find(e.qiyu)?.name ?? 'Something';
    return { title: name, text: 'The moon lies in the water where no moon should be. (An echo stirs.)', seal: false };
  }
  if (e.type === 'quest') return { title: 'Journal', text: `${gameContent.quests.find(e.quest)?.name ?? e.quest}: a new entry (J).`, seal: false };
  if (e.type === 'fate_tag') {
    const def = gameContent.fateTags.find(e.tag);
    return { title: `Fate: ${def?.name ?? e.tag}`, text: def?.description ?? '', seal: false };
  }
  return null;
}

function useEventToasts(): void {
  useEffect(() => {
    let seen = gameStore.getState().eventSeq;
    return gameStore.subscribe((s) => {
      if (s.eventSeq === seen) return;
      const fresh = s.events.filter((e) => e.seq > seen);
      seen = s.eventSeq;
      for (const { event } of fresh) {
        const t = toastFor(event);
        if (t) useAppStore.getState().showToast(t.title, t.text, t.seal);
      }
    });
  }, []);
}

export function DioramaHud({ frozen }: { frozen: boolean }) {
  const view = usePerceivedRun();
  const toast = useAppStore((s) => s.toast);
  const clearToast = useAppStore((s) => s.clearToast);
  const weatherOverride = useAppStore((s) => s.weatherOverride);
  const muted = useAppStore((s) => s.muted);
  const setScene = useAppStore((s) => s.setScene);
  useEventToasts();
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clearToast, TOAST_MS);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  if (!view) return null;
  const { calendar, pending, ended } = view;
  const talking = view.dialogue !== null;
  const zone = gameContent.zones.find(view.world.location.zone);
  const weather = weatherOverride ?? calendar.weather;
  const dispatch = (cmd: GameCommand) => () => void gameStore.getState().dispatch(cmd);

  return (
    <>
      {!frozen && <div key={view.world.location.zone} className={styles.fade} aria-hidden />}
      <header className={styles.plaque} data-testid="zone-plaque">
        <span className={styles.plaqueHanzi}>{zone?.hanzi}</span>
        <strong data-testid="zone-label">{zone?.name ?? view.world.location.zone}</strong>
        <div className={styles.plaqueLine}>
          <span data-testid="slot-label">{describeSlot(calendar.slot)}</span>
          <span>{MOON_LABEL[calendar.moon]}</span>
          <span data-testid="weather-label">{WEATHER_LABEL[weather]}</span>
        </div>
      </header>

      {toast && (
        <div key={toast.id} className={styles.toast} role="status" data-testid="toast">
          {toast.title && (
            <strong>
              {toast.title}
              {toast.seal && (
                <span className={styles.seal} title="Costs a time slot">
                  ⧗
                </span>
              )}
            </strong>
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {!talking && (
        <aside className={styles.dock} data-testid="dock">
          <div className={styles.actions}>
            {ended ? (
              <>
                <span className={styles.muted}>This life is over.</span>
                <button type="button" className={styles.button} onClick={() => setScene('wheel')} data-testid="hud-wheel">
                  Turn the Wheel
                </button>
              </>
            ) : pending?.kind === 'minigame' ? (
              <span className={styles.muted}>A session is open.</span>
            ) : pending ? (
              <span className={styles.muted}>An activity is under way.</span>
            ) : (
              <button
                type="button"
                className={styles.button}
                onClick={dispatch(REST)}
                title="Rest until the next slot (advances time)"
                data-testid="advance-slot"
              >
                Rest ⧗
              </button>
            )}
            <button type="button" className={styles.ghost} onClick={examineAhead} title="Examine (E / Space)">
              Examine
            </button>
            <button type="button" className={styles.ghost} onClick={toggleMute} aria-pressed={!muted} data-testid="sound">
              {muted ? 'Sound off' : 'Sound on'}
            </button>
            <button type="button" className={styles.ghost} onClick={() => useSettingsStore.getState().setOpen(true)} data-testid="hud-settings">
              Settings
            </button>
            <button type="button" className={styles.ghost} onClick={() => setScene('title')}>
              Title
            </button>
          </div>
          <details className={styles.drawer}>
            <summary>Activities &amp; status</summary>
            <RunPanel />
          </details>
        </aside>
      )}

      <QiyuPrompt />
      <SectOverlay />
      <DialogueBox />
      <footer className={styles.hint}>{talking ? TALK_HINT : WALK_HINT}</footer>
    </>
  );
}
