import type { ComponentChildren } from 'preact';
import type { Simulation } from '../../../sim/Simulation';
import { formatMoney, type Cents } from '../../../sim/core/money';
import { Icon } from '../../components/Icon';

export type Run = (r: { ok: true } | { ok: false; error: string }) => boolean;
export interface TabProps {
  sim: Simulation;
  run: Run;
}

/** Whole dollars when there are no cents to show. */
export const money = (c: Cents) => formatMoney(c).replace('.00', '');

/** "2 rooms", "1 room". */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** An on/off setting with its explanation. */
export function Switch({ on, title, children, disabled, onChange }: { on: boolean; title: string; children: ComponentChildren; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button class="row rb-switch" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}>
      <span class="row-main"><span class="row-title">{title}</span><span class="row-sub">{children}</span></span>
      <span class="rb-lamp"><Icon name={on ? 'on' : 'off'} scale={3} />{on ? 'On' : 'Off'}</span>
    </button>
  );
}

/** A bar from 0 to 100. */
export function Level({ label, value }: { label: string; value: number }) {
  return (
    <span class="skill-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
      <span style={{ width: `${Math.min(100, Math.round(value))}%` }} />
    </span>
  );
}
