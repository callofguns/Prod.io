import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import type { LabelSong } from '../../../sim/label';
import { short } from '../../../sim/industry';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { dayLabel } from '../beemi/parts';
import { Demo, SongGrade } from '../beemi/Releases';
import { Cover } from '../industry/bits';
import { money, type TabProps } from '../roomboss/parts';
import { todayOf, type Go } from './parts';

/** A song in any state: waiting, planned or out. */
export function SongRow({ sim, song: s, onPlan, showArtist = true }: { sim: Simulation; song: LabelSong; onPlan: () => void; showArtist?: boolean }) {
  const today = todayOf(sim);
  const sub = [showArtist && s.artist, s.beatId !== null ? 'Your beat' : s.store && 'Your beat, from your store'];
  if (s.status === 'vault') {
    return (
      <li>
        <button class="ind-row" onClick={onPlan}>
          <Demo id={s.id} />
          <span class="ind-main"><span class="ind-title">{s.title}</span><Facts class="ind-sub" items={sub} /><span class="ind-sub sh-new">Waiting for a date</span></span>
          <SongGrade quality={s.quality} />
          <Icon name="right" />
        </button>
      </li>
    );
  }
  if (s.status === 'planned') {
    const left = s.day! - today;
    return (
      <li class="ind-row">
        <Demo id={s.id} />
        <span class="ind-main"><span class="ind-title">{s.title}</span><Facts class="ind-sub" items={sub} /><span class="ind-sub">{s.campaign!.budget > 0 ? `${money(s.campaign!.budget)} campaign` : 'No campaign'}</span></span>
        <span class="ind-end"><span class="rel-date">{dayLabel(s.day!)}</span><span class="rel-left">{left <= 0 ? 'Today' : left === 1 ? 'Tomorrow' : `${left} days`}</span></span>
      </li>
    );
  }
  const net = Math.round((s.received - s.costs) / 100) * 100;
  return (
    <li class="ind-row sh-out">
      <Cover song={{ id: s.songId!, artistId: s.artistId }} />
      <span class="ind-main">
        <span class="ind-title">{s.title}</span>
        <Facts class="ind-sub" items={[showArtist && s.artist, dayLabel(s.day!), s.bestRank !== null && `Peaked at #${s.bestRank}`]} />
        <span class="ind-sub">{firstWeek(s, today)}</span>
      </span>
      <span class="ind-end"><span>{short(s.streams)}</span><span class={`rel-left ${net > 0 ? 'sh-good' : ''}`}>{money(Math.round(s.received / 100) * 100)} of {money(s.costs)}</span></span>
    </li>
  );
}

function firstWeek(s: LabelSong, today: number): string {
  const [low, high] = s.campaign!.forecast;
  if (today - s.day! < 7) return `Expected ${short(low)} to ${short(high)} in week one`;
  const word = s.firstWeek > high ? 'Better than expected' : s.firstWeek < low ? 'Below what you expected' : 'As expected';
  return `${word}: ${short(s.firstWeek)} in week one`;
}

/** Songs waiting for a plan, on their way and out. */
export function SongsTab({ sim, go }: TabProps & { go: (to: Go) => void }) {
  const { label } = sim;
  const vault = label.vault();
  const planned = label.planned();
  const out = label.released();
  const [all, setAll] = useState(false);
  const rows = (list: LabelSong[]) => <ul class="ind-list">{list.map((s) => <SongRow key={s.id} sim={sim} song={s} onPlan={() => go({ page: 'plan', songId: s.id })} />)}</ul>;
  return (
    <>
      <section>
        <h3 class="app-heading">Ready to release</h3>
        {vault.length === 0 ? <p class="app-empty">{label.roster().length === 0 ? 'Sign an artist first. They record on their own, and you can make songs together too.' : 'Nothing yet. Your artists record on their own. A session with you gets a song done in an afternoon.'}</p> : rows(vault)}
      </section>
      {planned.length > 0 && <section><h3 class="app-heading">Coming out</h3>{rows(planned)}</section>}
      <section>
        <h3 class="app-heading">Out now</h3>
        {out.length === 0 ? <p class="app-empty">Songs come out on Fridays. Here you see how they do.</p> : (
          <>
            {rows(all ? out : out.slice(0, 12))}
            {out.length > 12 && !all && <button class="link-button" onClick={() => setAll(true)}>Show all {out.length}</button>}
            <p class="app-empty">The second line on the right is what a song brought in so far, out of what it cost you.</p>
          </>
        )}
      </section>
    </>
  );
}
