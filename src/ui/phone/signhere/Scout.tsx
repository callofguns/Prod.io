import type { Simulation } from '../../../sim/Simulation';
import type { Prospect } from '../../../sim/systems/ScoutSystem';
import { GENRES, type GenreId } from '../../../content/music';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { Face } from '../industry/bits';
import { kindOf, Listeners, Potential, type Go } from './parts';

export interface ScoutFilter {
  genre: GenreId | 'all';
  sort: 'listeners' | 'growth';
}
const SHOWN = 25;
const GENRE_IDS = Object.keys(GENRES) as GenreId[];

/** Artists without a label: tips first, then everyone who might come. */
export function ScoutTab({ sim, go, filter, onFilter }: { sim: Simulation; go: (to: Go) => void; filter: ScoutFilter; onFilter: (f: ScoutFilter) => void }) {
  const tips = sim.scouting.tips();
  const meetings = sim.state.relations.bookings.filter((b) => b.meeting);
  const all = sim.scouting.prospects(filter.genre === 'all' ? undefined : filter.genre);
  if (filter.sort === 'growth') all.sort((a, b) => b.growth - a.growth);
  const near = all.filter((x) => x.chance !== 'no');
  const far = filter.sort === 'listeners' ? all.filter((x) => x.chance === 'no').slice(-5) : [];
  const row = (x: Prospect, extra?: string) => (
    <li key={x.person.id}>
      <button class="ind-row" onClick={() => go({ page: 'prospect', personId: x.person.id })}>
        <Face person={x.person} />
        <span class="ind-main">
          <span class="ind-title">{x.person.name}</span>
          <Facts class="ind-sub" items={[kindOf(x.person), x.chance === 'maybe' && 'Might say no']} />
          {extra && <span class="ind-sub sh-new">{extra}</span>}
          {x.potential !== null && <span class="ind-sub"><Potential value={x.potential} /></span>}
        </span>
        <span class="ind-end"><Listeners sim={sim} person={x.person} growth={x.growth} /></span>
        <Icon name="right" />
      </button>
    </li>
  );
  return (
    <>
      {meetings.length > 0 && (
        <section>
          <h3 class="app-heading">Coming to talk</h3>
          <ul class="rows">
            {meetings.map((b) => (
              <li key={b.id} class="row"><span class="row-main"><span class="row-title">{sim.industry.person(b.artistId)?.name}</span><span class="row-sub">At {sim.state.business.name}</span></span><span class="row-amount">{sim.relations.when(b.at)}</span></li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3 class="app-heading">Tips</h3>
        {tips.length === 0 ? <p class="app-empty">None right now. Friends in the business and your own talent scout tell you about good artists nobody knows yet.</p> : (
          <ul class="ind-list">{tips.map((t) => row(t.prospect, `From ${t.from ?? 'your scout'}`))}</ul>
        )}
      </section>
      <section>
        <h3 class="app-heading">Without a label</h3>
        <div class="tabs sh-genres" role="tablist" aria-label="Genre">
          {(['all', ...GENRE_IDS] as const).map((g) => (
            <button key={g} role="tab" aria-selected={filter.genre === g} class="tab" onClick={() => onFilter({ ...filter, genre: g })}>{g === 'all' ? 'All' : GENRES[g].name}</button>
          ))}
        </div>
        <div class="sh-list-head">
          <span class="app-empty">Monthly listeners</span>
          <button class="chart-toggle" onClick={() => onFilter({ ...filter, sort: filter.sort === 'growth' ? 'listeners' : 'growth' })}>{filter.sort === 'growth' ? 'Fastest growing' : 'Biggest first'}</button>
        </div>
        {near.length === 0 ? <p class="app-empty">Nobody here would sign with you yet. A studio that sounds better, a few releases and friends all help.</p> : <ul class="ind-list">{near.slice(0, SHOWN).map((x) => row(x))}</ul>}
      </section>
      {far.length > 0 && (
        <section>
          <h3 class="app-heading">Out of reach for now</h3>
          <ul class="ind-list">{far.map((x) => row(x))}</ul>
          <p class="app-empty">Bigger names come once your label has some success, or if you are close.</p>
        </section>
      )}
    </>
  );
}
