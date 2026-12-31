import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import type { UnitId } from '../../../content/empire';
import { useSimEvents } from '../../hooks/useSim';
import type { AppId } from '../Phone';
import type { Run } from '../roomboss/parts';
import { StartGroup } from './StartGroup';
import { GroupTab } from './GroupTab';
import { PeoplePage } from './PeoplePage';
import { BooksPage } from './BooksPage';
import { ApplicationPage, ClientPage, DistroTab } from './Distro';
import { BriefPage, DealsTab } from './Deals';
import { AskPage, ArtistsTab, ManagedPage } from './Artists';
import { MerchPage } from './MerchPage';
import { ClubTab, SitesPage } from './Club';
import { ShowPage } from './ShowPage';
import type { EmpireTab, Go } from './parts';

const NAMES: Record<EmpireTab, string> = { group: 'Group', distro: 'Distro', deals: 'Deals', artists: 'Artists', club: 'Club' };
const UNIT: Record<EmpireTab, UnitId> = { group: 'group', distro: 'distro', deals: 'publishing', artists: 'mgmt', club: 'club' };

/** Everything the group owns: the dashboard, distribution, publishing, management and the club. */
export function TopFloorApp({ sim, start, onOpenApp, onError }: { sim: Simulation; start: EmpireTab; onOpenApp: (app: AppId) => void; onError: (message: string) => void }) {
  useSimEvents(sim, ['empireChanged', 'labelChanged', 'cashChanged', 'hour', 'relationsChanged', 'businessChanged', 'areaChanged']);
  const [tab, setTab] = useState<EmpireTab>(start);
  // Pages stack, so back always returns to where you came from.
  const [stack, setStack] = useState<Go[]>([]);
  const top = useRef<HTMLDivElement>(null);
  const open = sim.empire.active();
  // Every tab starts at its top.
  useLayoutEffect(() => top.current?.closest('.phone-body')?.scrollTo(0, 0), [tab, open]);
  const run: Run = (r) => {
    if (!r.ok) onError(r.error);
    return r.ok;
  };
  if (!open) return <StartGroup sim={sim} run={run} />;

  const go = (to: Go) => setStack((s) => [...s, to]);
  const page = stack.at(-1);
  const from = stack.at(-2);
  const backTo = from?.page === 'managed' ? sim.mgmt.managed(from.id)?.name ?? 'artists' : NAMES[tab].toLowerCase();
  const props = { sim, run, go, backTo, onBack: () => setStack((s) => s.slice(0, -1)) };
  switch (page?.page) {
    case 'people': return <PeoplePage {...props} />;
    case 'books': return <BooksPage {...props} />;
    case 'application': return <ApplicationPage key={page.id} {...props} id={page.id} />;
    case 'client': return <ClientPage key={page.id} {...props} id={page.id} />;
    case 'brief': return <BriefPage key={page.id} {...props} id={page.id} />;
    case 'managed': return <ManagedPage key={page.id} {...props} id={page.id} />;
    case 'ask': return <AskPage key={page.personId} {...props} personId={page.personId} />;
    case 'merch': return <MerchPage key={page.personId} {...props} personId={page.personId} />;
    case 'sites': return <SitesPage {...props} />;
    case 'show': return <ShowPage {...props} festival={page.festival} />;
  }

  const alerts = sim.empire.alerts();
  const body = { sim, run, go, onTab: setTab, onOpenApp };
  return (
    <div class="app" ref={top}>
      <div class="tabs tabs-five" role="tablist">
        {(Object.keys(NAMES) as EmpireTab[]).map((t) => {
          const alert = alerts.find((a) => a.unit === UNIT[t])?.text;
          return <button key={t} role="tab" aria-selected={tab === t} class="tab" onClick={() => setTab(t)}>{NAMES[t]}{alert && <span class="tab-alert" role="img" aria-label={alert} />}</button>;
        })}
      </div>
      {sim.state.empire.dry && tab !== 'group' && <p class="rb-alert">{sim.state.empire.name} is out of money. Put some in under Group.</p>}
      {tab === 'group' && <GroupTab {...body} />}
      {tab === 'distro' && <DistroTab {...body} />}
      {tab === 'deals' && <DealsTab {...body} />}
      {tab === 'artists' && <ArtistsTab {...body} />}
      {tab === 'club' && <ClubTab {...body} />}
    </div>
  );
}
