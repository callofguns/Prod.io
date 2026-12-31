import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import type { Cents } from '../../../sim/core/money';
import type { MerchDrop } from '../../../sim/empire';
import type { AppId } from '../Phone';
import { MINUTES_PER_DAY, toCalendar } from '../../../sim/core/time';
import { dayLabel } from '../beemi/parts';
import { money, type TabProps } from '../roomboss/parts';
import { COMPANIES } from '../../../content/empire';

export type EmpireTab = 'group' | 'distro' | 'deals' | 'artists' | 'club';

/** Pages that open on top of a tab. */
export type Go =
  | { page: 'people' }
  | { page: 'books' }
  | { page: 'application'; id: number }
  | { page: 'client'; id: number }
  | { page: 'brief'; id: number }
  | { page: 'managed'; id: number }
  | { page: 'ask'; personId: number }
  | { page: 'merch'; personId: number }
  | { page: 'sites' }
  | { page: 'show'; festival: boolean };

export interface PageProps extends TabProps {
  go: (to: Go) => void;
  backTo: string;
  onBack: () => void;
}
export type TabBody = TabProps & { go: (to: Go) => void; onTab: (tab: EmpireTab) => void; onOpenApp: (app: AppId) => void };

export const empire = (sim: Simulation) => sim.state.empire;
export const weekday = (day: number) => toCalendar((day - 1) * MINUTES_PER_DAY).weekday;
export const dateOf = (day: number) => `${weekday(day)} ${dayLabel(day)}`;
export const inDays = (n: number) => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
/** What you think they'd say, without giving it away completely. */
export const guess = (interest: number) => (interest >= 62 ? 'They would like this' : interest >= 43 ? 'Hard to say' : 'They want more than this');
export const guessClass = (interest: number) => (interest >= 62 ? 'sh-good' : interest >= 43 ? '' : 'sh-bad');

const START = {
  distro: `Start for ${money(COMPANIES.distro.setup)}`,
  publishing: `Start for ${money(COMPANIES.publishing.setup)}`,
  mgmt: `Start for ${money(COMPANIES.mgmt.setup)}`,
};

/** One of a few choices, side by side. */
export function Choices<T extends string | number>({ label, class: cls, options, value, onPick }: {
  label: string; class: string; value: T | null; onPick: (v: T) => void;
  options: { id: T; name: string; sub?: string | undefined; off?: boolean }[];
}) {
  return (
    <div class={cls} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={o.id === value} class="deal-option" disabled={o.off} onClick={() => onPick(o.id)}>
          <span class="deal-cash">{o.name}</span>
          {o.sub && <span class="deal-share">{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}

/** A button that asks once more before it does something you can't take back. */
export function Confirm({ label, text, yes, no = 'Keep it', quiet, disabled, onYes }: {
  label: string; text: ComponentChildren; yes: string; no?: string; quiet?: boolean; disabled?: boolean; onYes: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // The answers may sit below the edge of a small screen.
  useEffect(() => {
    if (asking) box.current?.scrollIntoView({ block: 'nearest' });
  }, [asking]);
  if (!asking) return <button class={quiet ? 'order quiet' : 'link-button danger-link'} disabled={disabled} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div class="tf-ask" ref={box}>
      <p class="app-empty">{text}</p>
      <div class="offer-actions">
        <button class={`ghost-button ${quiet ? '' : 'danger-link'}`} onClick={() => { setAsking(false); onYes(); }}>{yes}</button>
        <button class="ghost-button" onClick={() => setAsking(false)}>{no}</button>
      </div>
    </div>
  );
}

/** Shown where a company would be, before you start it. */
export function StartCompany({ sim, run, company, children }: TabProps & { company: 'distro' | 'publishing' | 'mgmt'; children: ComponentChildren }) {
  const blocked = sim.empire.startBlocker(company);
  return (
    <section class="rb-intro">
      {children}
      <button class="order sh-go" disabled={!!blocked} onClick={() => run(sim.dispatch('startCompany', { company }))}>{START[company]}</button>
      {blocked && <p class="app-empty">{blocked}</p>}
    </section>
  );
}

/** Who runs this for you, so you know which work is left. */
export function RunBy({ sim, role, go }: { sim: Simulation; role: 'distro' | 'publishing' | 'mgmt' | 'club'; go: (to: Go) => void }) {
  const d = sim.directors.of(role);
  if (!d) return null;
  return (
    <section class="sh-line">
      <p class="app-empty">{d.name} does the daily work here. You can still step in.</p>
      <button class="link-button" onClick={() => go({ page: 'people' })}>Rules</button>
    </section>
  );
}

export const dropLine = (d: MerchDrop) => `${(d.size - d.left).toLocaleString('en-US')} of ${d.size.toLocaleString('en-US')} sold`;
/** Why something can't be done, in whole dollars. */
export const Problem = ({ text }: { text: string | null }) => (text ? <p class="app-empty tf-why">{text.replaceAll('.00', '')}</p> : null);
/** Whole dollars, for amounts where cents only get in the way. */
export const whole = (c: Cents) => money(Math.round(c / 100) * 100);
