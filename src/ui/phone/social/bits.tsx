import type { Simulation } from '../../../sim/Simulation';
import type { CommandResult } from '../../../sim/core/commands';
import type { DmOption } from '../../../sim/systems/RelationSystem';
import { LEVEL_NAMES } from '../../../content/relations';
import { MINUTES_PER_DAY, toCalendar } from '../../../sim/core/time';
import { Icon, type IconName } from '../../components/Icon';

const SEGMENTS = 10;

/** Runs a command and shows why it failed, from any page. */
export function attempt(sim: Simulation, result: CommandResult): boolean {
  if (!result.ok) sim.events.emit('notice', { text: result.error, tone: 'bad' });
  return result.ok;
}

/** What you are to each other: a word and a small bar. */
export function Bond({ sim, personId }: { sim: Simulation; personId: number }) {
  const level = sim.relations.level(personId);
  const lit = Math.max(1, Math.round((sim.relations.bond(personId) / 100) * SEGMENTS));
  return (
    <span class={`dm-bond ${level}`}>
      <span class="visually-hidden">Relationship: </span>
      <span class="dm-bond-word">{LEVEL_NAMES[level]}</span>
      <span class="dm-bond-bar" aria-hidden="true">{Array.from({ length: SEGMENTS }, (_, i) => <span key={i} class={i < lit ? 'on' : ''} />)}</span>
    </span>
  );
}

const dayLabel = (day: number) => {
  const t = toCalendar((day - 1) * MINUTES_PER_DAY);
  return `${t.month} ${t.date}`;
};

/** What moved the relationship lately, newest first. */
export function BondHistory({ sim, personId, name }: { sim: Simulation; personId: number; name: string }) {
  const log = (sim.relations.find(personId)?.log ?? []).filter((e) => e.why).slice(-4).reverse();
  if (log.length === 0) return null;
  return (
    <section>
      <h3 class="app-heading">You and {name}</h3>
      <ul class="dm-history">
        {log.map((e, i) => {
          const way: IconName = e.delta > 0 ? 'up' : e.delta < 0 ? 'down' : 'flat';
          return (
            <li key={i}>
              <span class={`dm-way ${way}`}><Icon name={way} /><span class="visually-hidden">{way === 'up' ? 'Better: ' : way === 'down' ? 'Worse: ' : ''}</span></span>
              <span class="dm-why">{e.why}</span>
              <span class="row-time">{dayLabel(e.day)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Written lines to choose from. Tapping one sends it. */
export function LineChoices({ options, label, onPick }: { options: DmOption[]; label: string; onPick: (choice: string) => void }) {
  return (
    <div class="dm-lines" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.choice} class="dm-line" disabled={!!o.blocked} onClick={() => onPick(o.choice)}>
          {o.text}
          {(o.blocked ?? o.detail) && <span class="dm-line-detail">{o.blocked ?? o.detail}</span>}
        </button>
      ))}
    </div>
  );
}
