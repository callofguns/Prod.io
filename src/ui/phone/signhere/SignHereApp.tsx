import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import { useSimEvents } from '../../hooks/useSim';
import { Chat } from '../social/Chat';
import { useDetailScroll } from '../industry/bits';
import type { Run } from '../roomboss/parts';
import { StartLabel } from './StartLabel';
import { ArtistsTab } from './Artists';
import { ArtistPage } from './ArtistPage';
import { ScoutTab, type ScoutFilter } from './Scout';
import { ProspectPage } from './ProspectPage';
import { SongsTab } from './Songs';
import { PlanPage } from './PlanPage';
import { MoneyTab } from './Money';
import { TeamTab } from './Team';
import type { Go } from './parts';

type Tab = 'artists' | 'scout' | 'songs' | 'money' | 'team';

/** Runs your record label: artists, scouting, releases, money and staff. */
export function SignHereApp({ sim, onError }: { sim: Simulation; onError: (message: string) => void }) {
  useSimEvents(sim, ['labelChanged', 'cashChanged', 'hour', 'relationsChanged', 'industryChanged', 'activityChanged']);
  const [tab, setTab] = useState<Tab>('artists');
  // Pages stack, so back always returns to where you came from.
  const [stack, setStack] = useState<Go[]>([]);
  const [filter, setFilter] = useState<ScoutFilter>({ genre: 'all', sort: 'listeners' });
  const run: Run = (r) => {
    if (!r.ok) onError(r.error);
    return r.ok;
  };
  if (!sim.label.active()) return <StartLabel sim={sim} run={run} />;

  const go = (to: Go) => setStack((s) => [...s, to]);
  const back = () => setStack((s) => s.slice(0, -1));
  const page = stack.at(-1);
  const from = stack.at(-2);
  const nameOf = (g: Go | undefined): string => {
    if (!g) return tab === 'artists' ? 'your artists' : tab === 'scout' ? 'scouting' : tab;
    if (g.page === 'artist') return sim.label.contract(g.contractId)?.artist ?? 'your artists';
    if (g.page === 'plan') return sim.label.song(g.songId)?.title ?? 'songs';
    return sim.industry.person(g.personId)?.name ?? 'the list';
  };
  const props = { sim, run, go, backTo: nameOf(from), onBack: back };
  if (page?.page === 'artist') return <ArtistPage key={page.contractId} {...props} contractId={page.contractId} />;
  if (page?.page === 'prospect') return <ProspectPage key={page.personId} {...props} personId={page.personId} />;
  if (page?.page === 'plan') return <PlanPage key={page.songId} {...props} songId={page.songId} />;
  if (page?.page === 'chat') return <ChatPage sim={sim} personId={page.personId} backTo={props.backTo} onBack={back} />;

  const tabs: { id: Tab; name: string; alert?: string }[] = [
    { id: 'artists', name: 'Artists', ...(sim.label.roster().some((r) => r.contract.issue) ? { alert: 'someone wants to talk' } : {}) },
    { id: 'scout', name: 'Scout' },
    { id: 'songs', name: 'Songs', ...(sim.label.vault().length > 0 ? { alert: 'songs are waiting' } : {}) },
    { id: 'money', name: 'Money', ...(sim.state.label.dry ? { alert: 'the label is out of money' } : {}) },
    { id: 'team', name: 'Team' },
  ];
  return (
    <div class="app">
      <div class="tabs tabs-five" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} class="tab" onClick={() => setTab(t.id)}>{t.name}{t.alert && <span class="tab-alert" role="img" aria-label={t.alert} />}</button>
        ))}
      </div>
      {sim.state.label.dry && tab !== 'money' && <p class="rb-alert">{sim.state.label.name} is out of money. Nobody records until you put some in under Money.</p>}
      {tab === 'artists' && <ArtistsTab sim={sim} run={run} go={go} onScout={() => setTab('scout')} />}
      {tab === 'scout' && <ScoutTab sim={sim} go={go} filter={filter} onFilter={setFilter} />}
      {tab === 'songs' && <SongsTab sim={sim} run={run} go={go} />}
      {tab === 'money' && <MoneyTab sim={sim} run={run} />}
      {tab === 'team' && <TeamTab sim={sim} run={run} />}
    </div>
  );
}

function ChatPage(props: { sim: Simulation; personId: number; backTo: string; onBack: () => void }) {
  const top = useDetailScroll();
  return <div class="dm-fill" ref={top}><Chat {...props} /></div>;
}
