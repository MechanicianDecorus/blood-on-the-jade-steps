/**
 * @module ui/settings/SettingsModal
 * The settings scroll (docs/08 M8), opened from the title and from the
 * in-game HUD: quality preset, volumes and mute, and accessibility (screen
 * shake, no flashes, reduced motion). Every change applies at once and is
 * saved (ui/settings/settingsStore.ts). Escape or the close seal dismisses it;
 * opening it plays the scroll unfurl, each control the bamboo click
 * (ui/audio.ts).
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { QUALITY_PRESETS, type QualityPreset, type Volumes } from './settingsState.ts';
import { useAppStore } from '../store.ts';
import { useSettingsStore } from './settingsStore.ts';
import styles from './SettingsModal.module.css';

const QUALITY_LABEL: Readonly<Record<QualityPreset, { readonly name: string; readonly hint: string }>> = {
  low: { name: 'Low', hint: 'No depth of field, grain or colour grade; small shadows; 1× pixels' },
  medium: { name: 'Medium', hint: 'Colour grade and grain; no depth of field' },
  high: { name: 'High', hint: 'Everything: depth of field in battle, full shadows' },
};

const VOLUME_LABEL: Readonly<Record<keyof Volumes, string>> = { master: 'Master', music: 'Music', sfx: 'Effects' };

function Slider(props: { readonly id: string; readonly label: string; readonly value: number; readonly testId: string; readonly onChange: (v: number) => void; readonly disabled?: boolean }) {
  const pct = Math.round(props.value * 100);
  return (
    <div className={styles.slider}>
      <label htmlFor={props.id}>{props.label}</label>
      <input
        id={props.id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={pct}
        disabled={props.disabled}
        data-testid={props.testId}
        onChange={(e) => props.onChange(Number(e.currentTarget.value) / 100)}
      />
      <output htmlFor={props.id}>{props.disabled ? 'Off' : `${pct}%`}</output>
    </div>
  );
}

function Toggle(props: { readonly label: string; readonly hint: string; readonly checked: boolean; readonly testId: string; readonly onChange: (v: boolean) => void }) {
  return (
    <label className={styles.toggle}>
      <input type="checkbox" checked={props.checked} data-testid={props.testId} onChange={(e) => props.onChange(e.currentTarget.checked)} />
      <span>
        <strong>{props.label}</strong>
        <small>{props.hint}</small>
      </span>
    </label>
  );
}

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <fieldset className={styles.section}>
      <legend>{title}</legend>
      {children}
    </fieldset>
  );
}

export function SettingsModal() {
  const open = useSettingsStore((s) => s.open);
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);
  const setOpen = useSettingsStore((s) => s.setOpen);
  // The live mute (a session's ?mute=1 included), so the box agrees with the HUD's Sound button.
  const muted = useAppStore((s) => s.muted);
  const id = useId();
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, setOpen]);

  if (!open) return null;
  return (
    <div className={styles.backdrop} onPointerDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className={styles.scroll} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} data-testid="settings-modal">
        <header className={styles.head}>
          <span className={styles.hanzi}>设置</span>
          <h2 id={`${id}-title`}>Settings</h2>
          <button ref={close} type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="Close settings" data-testid="settings-close">
            ×
          </button>
        </header>

        <Section title="Quality">
          <div className={styles.presets} role="radiogroup" aria-label="Quality preset">
            {QUALITY_PRESETS.map((q) => (
              <button
                key={q}
                type="button"
                role="radio"
                aria-checked={settings.quality === q}
                className={settings.quality === q ? styles.presetOn : styles.preset}
                onClick={() => update({ quality: q })}
                data-testid={`quality-${q}`}
              >
                {QUALITY_LABEL[q].name}
              </button>
            ))}
          </div>
          <p className={styles.note}>{QUALITY_LABEL[settings.quality].hint}.</p>
        </Section>

        <Section title="Sound">
          {(Object.keys(VOLUME_LABEL) as (keyof Volumes)[]).map((k) => (
            <Slider
              key={k}
              id={`${id}-vol-${k}`}
              label={VOLUME_LABEL[k]}
              value={settings.volume[k]}
              testId={`volume-${k}`}
              onChange={(v) => update({ volume: { [k]: v } })}
            />
          ))}
          <Toggle label="Mute" hint="Silence everything (the Sound button in the HUD does the same)" checked={muted} testId="setting-muted" onChange={(muted) => update({ muted })} />
        </Section>

        <Section title="Accessibility">
          <Slider
            id={`${id}-shake`}
            label="Screen shake"
            value={settings.shake}
            testId="setting-shake"
            disabled={settings.reducedMotion}
            onChange={(shake) => update({ shake })}
          />
          <Toggle
            label="No flashes"
            hint="Storm lightning and red flashes become a steady glow"
            checked={settings.noFlashes}
            testId="setting-no-flashes"
            onChange={(noFlashes) => update({ noFlashes })}
          />
          <Toggle
            label="Reduced motion"
            hint="Half-length hit-stop, no shake, no grain or drifting particles, no pulsing"
            checked={settings.reducedMotion}
            testId="setting-reduced-motion"
            onChange={(reducedMotion) => update({ reducedMotion })}
          />
        </Section>
        <p className={styles.saved}>Saved on this device. A new life keeps them.</p>
      </div>
    </div>
  );
}
