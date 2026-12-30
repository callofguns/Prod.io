import type { Simulation } from '../../../sim/Simulation';
import type { Person } from '../../../sim/industry';
import { short } from '../../../sim/industry';
import type { DealTerms } from '../../../sim/label';
import { toCalendar } from '../../../sim/core/time';
import { INDUSTRY } from '../../../content/industry';
import { GENRES } from '../../../content/music';
import { MOOD, POTENTIAL_NAMES, SIGNING } from '../../../content/label';
import { Icon } from '../../components/Icon';

/** Where a tap in the app can take you. */
export type Go =
  | { page: 'artist'; contractId: number }
  | { page: 'prospect'; personId: number }
  | { page: 'plan'; songId: number }
  | { page: 'chat'; personId: number };

export const todayOf = (sim: Simulation) => toCalendar(sim.state.clock.totalMinutes).day;
export const percent = (v: number) => `${Math.round(v * 100)}%`;

/** "7 months left", "12 days left". */
export const timeLeft = (days: number) => (days > 60 ? `${Math.round(days / 30.4)} months left` : days === 1 ? '1 day left' : `${Math.max(0, days)} days left`);

export const kindOf = (p: Person) => `${GENRES[p.genre].name} ${p.role}`;

/** A deal in one or two sentences. */
export function dealWords(d: Pick<DealTerms, 'kind' | 'royalty' | 'shows'>): string {
  if (d.kind === 'split') return `Costs come off first. They get ${percent(d.royalty)} of what's left, you get ${percent(1 - d.royalty)}.`;
  const songs = `They get ${percent(d.royalty)} of the money from their songs and you keep the rest.`;
  return d.shows > 0 ? `${songs} You also get ${percent(d.shows)} of their shows and merch.` : songs;
}

/** Listeners now, and how that moved in the last month. */
export function Listeners({ sim, person, growth }: { sim: Simulation; person: Person; growth: number }) {
  const pct = Math.round(growth * 100);
  return (
    <span class="sh-listeners">
      <span>{short(sim.industry.listeners(person))}</span>
      {pct !== 0 && (
        <span class={`ind-move ${pct > 0 ? 'up' : 'down'}`} aria-label={`${pct > 0 ? 'Up' : 'Down'} ${Math.abs(pct)} percent this month`}>
          <Icon name={pct > 0 ? 'up' : 'down'} scale={1} />{Math.abs(pct)}%
        </span>
      )}
    </span>
  );
}

/** Five squares for how good someone could get. */
export function Potential({ value }: { value: number | null }) {
  return (
    <span class="sh-potential">
      <span class="sh-pips" aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <span key={n} class={value !== null && n <= value ? 'sh-pip-on' : ''} />)}</span>
      {value === null ? 'Unknown' : POTENTIAL_NAMES[value]}
    </span>
  );
}

/** How an artist feels, coloured when it's good or bad news. */
export function Mood({ sim, personId }: { sim: Simulation; personId: number }) {
  const bond = sim.relations.bond(personId);
  return <span class={bond >= 65 ? 'sh-good' : bond < SIGNING.stayBond ? 'sh-bad' : ''}>{sim.label.moodWord(personId)}</span>;
}

/** What a mood means for how they work. */
export function moodNote(sim: Simulation, personId: number): string {
  const bond = sim.relations.bond(personId);
  if (bond < MOOD.stop) return 'Not recording for you any more.';
  if (bond < MOOD.slow) return 'Works slowly and will leave when the contract ends.';
  return bond < SIGNING.stayBond ? 'Will leave when the contract ends.' : '';
}

/** Monthly listeners over the last weeks, as bars. */
export function History({ sim, person }: { sim: Simulation; person: Person }) {
  const weeks = [...person.history, person.fame].map((f) => INDUSTRY.listeners(f));
  if (weeks.length < 3) return null;
  const top = Math.max(...weeks);
  return (
    <figure class="sh-history">
      <div class="sh-bars" role="img" aria-label={`Monthly listeners over ${weeks.length - 1} weeks, from ${short(weeks[0]!)} to ${short(sim.industry.listeners(person))}`}>
        {weeks.map((v, i) => <span key={i} style={{ height: `${Math.max(6, Math.round((v / top) * 100))}%` }} />)}
      </div>
      <figcaption><span>{weeks.length - 1} weeks ago: {short(weeks[0]!)}</span><span>Now: {short(weeks.at(-1)!)}</span></figcaption>
    </figure>
  );
}
