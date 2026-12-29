import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import { BRANDS } from '../../../content/brands';
import { useSimEvents } from '../../hooks/useSim';
import { ChirpCard } from './ChirpCard';
import { PersonPage } from './PersonPage';
import { BeefCard } from '../social/BeefCard';

/** Chirp: what the industry is talking about. */
export function ChirpApp({ sim }: { sim: Simulation }) {
  useSimEvents(sim, ['industryChanged', 'minute']);
  const [tab, setTab] = useState<'all' | 'following'>('all');
  const [person, setPerson] = useState<number | null>(null);
  if (person !== null) return <PersonPage key={person} sim={sim} personId={person} backTo={BRANDS.microblog} onBack={() => setPerson(null)} onOpen={setPerson} />;
  const feed = sim.industry.feed(tab === 'following').slice(0, 60);
  return (
    <div class="app ind-app">
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'all'} class="tab" onClick={() => setTab('all')}>For you</button>
        <button role="tab" aria-selected={tab === 'following'} class="tab" onClick={() => setTab('following')}>Following</button>
      </div>
      <BeefCard sim={sim} onOpen={setPerson} />
      {feed.length === 0 ? (
        <p class="app-empty">{sim.state.industry.following.length === 0
          ? 'Tap someone\'s post and follow them to see their posts here.'
          : 'Nobody you follow has posted lately.'}</p>
      ) : <ul class="chirp-feed">{feed.map((c) => <ChirpCard key={c.id} sim={sim} chirp={c} onOpen={setPerson} />)}</ul>}
    </div>
  );
}
