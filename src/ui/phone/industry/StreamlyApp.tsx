import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import { PLAYER_ID, short, type Song } from '../../../sim/industry';
import { STAGE_NAMES } from '../../../content/industry';
import { BRANDS } from '../../../content/brands';
import { GENRES, type GenreId } from '../../../content/music';
import { MINUTES_PER_DAY, toCalendar } from '../../../sim/core/time';
import { useSimEvents } from '../../hooks/useSim';
import { Icon } from '../../components/Icon';
import { Cover, Face } from './bits';
import { PersonPage } from './PersonPage';

type Tab = 'chart' | 'new' | 'artists';
type Filter = 'all' | GenreId;

const dayLabel = (day: number) => {
  const t = toCalendar((day - 1) * MINUTES_PER_DAY);
  return `${t.month} ${t.date}`;
};

function Move({ last, rank }: { last: number | null; rank: number }) {
  if (last === null) return <span class="ind-move new">New</span>;
  if (last === rank) return <span class="ind-move"><Icon name="flat" scale={1} /></span>;
  const up = last > rank;
  return <span class={`ind-move ${up ? 'up' : 'down'}`} aria-label={`${up ? 'Up' : 'Down'} ${Math.abs(last - rank)}`}><Icon name={up ? 'up' : 'down'} scale={1} />{Math.abs(last - rank)}</span>;
}

/** Streamly: the weekly Top 50, new releases and artists. */
export function StreamlyApp({ sim }: { sim: Simulation }) {
  useSimEvents(sim, ['industryChanged']);
  const [tab, setTab] = useState<Tab>('chart');
  const [filter, setFilter] = useState<Filter>('all');
  const [person, setPerson] = useState<number | null>(null);
  if (person !== null) return <PersonPage key={person} sim={sim} personId={person} backTo={BRANDS.streaming} onBack={() => setPerson(null)} onOpen={setPerson} />;

  const { industry } = sim;
  const { chart, chartDay } = sim.state.industry;
  const credit = (song: Song) => {
    const lead = industry.person(song.artistId)?.name ?? 'Unknown';
    const feat = song.featId ? industry.person(song.featId)?.name : null;
    return feat ? `${lead} ft. ${feat}` : lead;
  };
  const wants = (g: GenreId) => filter === 'all' || g === filter;

  return (
    <div class="app ind-app">
      <div class="tabs" role="tablist">
        {([['chart', 'Top 50'], ['new', 'New'], ['artists', 'Artists']] as const).map(([id, name]) => (
          <button key={id} role="tab" aria-selected={tab === id} class="tab" onClick={() => setTab(id)}>{name}</button>
        ))}
      </div>
      <div class="ind-filters" role="group" aria-label="Genre">
        {(['all', ...Object.keys(GENRES)] as Filter[]).map((f) => (
          <button key={f} class="ind-chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : GENRES[f].name}</button>
        ))}
      </div>

      {tab === 'chart' && (
        <section>
          <p class="ind-caption">Week of {dayLabel(chartDay - 7)}. New chart every Monday.</p>
          <ol class="ind-list">
            {chart.map((e, i) => {
              const song = industry.song(e.songId);
              if (!song || !wants(song.genre)) return null;
              return (
                <li key={e.songId}>
                  <button class="ind-row" onClick={() => setPerson(song.artistId)}>
                    <span class="ind-pos"><span class="ind-rank">{i + 1}</span><Move last={e.last} rank={i + 1} /></span>
                    <Cover song={song} />
                    <span class="ind-main"><span class="ind-title">{song.title}</span><span class="ind-sub">{credit(song)}</span>{song.producerId === PLAYER_ID && <span class="ind-sub bee-new">Your beat</span>}</span>
                    <span class="ind-end">{short(e.streams)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {tab === 'new' && (
        <section>
          <p class="ind-caption">New songs drop on Fridays.</p>
          <ul class="ind-list">
            {industry.newReleases().filter((x) => wants(x.genre)).map((song) => (
              <li key={song.id}>
                <button class="ind-row" onClick={() => setPerson(song.artistId)}>
                  <Cover song={song} />
                  <span class="ind-main">
                    <span class="ind-title">{song.title}</span>
                    <span class="ind-sub">{credit(song)}</span>
                    <span class={`ind-sub ${song.producerId === PLAYER_ID ? 'bee-new' : ''}`}>Produced by {industry.producerName(song)}</span>
                  </span>
                  <span class="ind-end">{dayLabel(song.day)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'artists' && (
        <section>
          <p class="ind-caption">By monthly listeners.</p>
          <ol class="ind-list">
            {industry.artists(filter === 'all' ? undefined : filter).map((p) => (
              <li key={p.id}>
                <button class="ind-row" onClick={() => setPerson(p.id)}>
                  <Face person={p} />
                  <span class="ind-main"><span class="ind-title">{p.name}</span><span class="ind-sub"><span class={`ind-stage ${p.stage}`}>{STAGE_NAMES[p.stage]}</span> {industry.labelName(p)}</span></span>
                  <span class="ind-end">{short(industry.listeners(p))}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
