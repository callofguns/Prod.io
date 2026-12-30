import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import { BRANDS } from '../../../content/brands';
import { AREAS, DISTRICTS } from '../../../content/city';
import { PROPERTY, SITES } from '../../../content/business';
import { useSimEvents } from '../../hooks/useSim';
import { TodayTab } from './Today';
import { PricesTab } from './Prices';
import { StaffTab } from './Staff';
import { StudioTab } from './StudioTab';
import { ReviewsTab } from './Reviews';
import { count, money, type Run } from './parts';

type Tab = 'today' | 'prices' | 'staff' | 'studio' | 'reviews';

/** Runs your own studio: bookings, prices, staff, equipment and reviews. */
export function RoomBossApp({ sim, onError, onClose }: { sim: Simulation; onError: (message: string) => void; onClose: () => void }) {
  useSimEvents(sim, ['businessChanged', 'cashChanged', 'hour', 'activityChanged', 'areaChanged']);
  const [tab, setTab] = useState<Tab>('today');
  const run: Run = (r) => {
    if (!r.ok) onError(r.error);
    return r.ok;
  };
  if (!sim.property.site()) return <NoStudio sim={sim} />;

  const { broken } = sim.state.business;
  const tabs: { id: Tab; name: string; alert?: boolean }[] = [
    { id: 'today', name: 'Today' },
    { id: 'prices', name: 'Prices' },
    { id: 'staff', name: 'Staff' },
    { id: 'studio', name: 'Studio', alert: broken.length > 0 },
    { id: 'reviews', name: 'Reviews' },
  ];
  return (
    <div class="app">
      <div class="tabs tabs-five" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} class="tab" onClick={() => setTab(t.id)}>{t.name}{t.alert && <span class="tab-alert" role="img" aria-label="needs a repair" />}</button>
        ))}
      </div>
      {tab === 'today' && <TodayTab sim={sim} run={run} onStarted={onClose} />}
      {tab === 'prices' && <PricesTab sim={sim} run={run} />}
      {tab === 'staff' && <StaffTab sim={sim} run={run} />}
      {tab === 'studio' && <StudioTab sim={sim} run={run} />}
      {tab === 'reviews' && <ReviewsTab sim={sim} />}
    </div>
  );
}

function NoStudio({ sim }: { sim: Simulation }) {
  const kept = Object.values(sim.state.business.equipment).filter((level) => level > 0).length;
  return (
    <div class="app">
      <section class="rb-intro">
        <p class="detail-title">You don't have a studio yet</p>
        <p class="app-empty">Rent a small one, and artists book it by the hour. You set the price and hire engineers to run it. Your own sessions there are free.</p>
        <p class="app-empty">Go to {BRANDS.realty} in the {DISTRICTS.arts.name}. It opens at {AREAS.realty.hours!.open}:00.</p>
      </section>
      <section>
        <h3 class="app-heading">For rent</h3>
        <ul class="rows">
          {Object.values(SITES).map((s) => (
            <li key={s.id} class="row">
              <span class="row-main"><span class="row-title">{s.name}</span><span class="row-sub">{count(s.rooms, 'room')}, {money(s.rent * PROPERTY.depositWeeks)} deposit</span></span>
              <span class="row-amount">{money(s.rent)} a week</span>
            </li>
          ))}
        </ul>
        {kept > 0 && <p class="app-empty">Your equipment is in storage and comes with you.</p>}
      </section>
    </div>
  );
}
