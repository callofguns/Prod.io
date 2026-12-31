import type { Simulation } from '../../sim/Simulation';
import { AREAS, DISTRICTS, TRANSIT, type AreaId, type DistrictId } from '../../content/city';
import { BRANDS } from '../../content/brands';
import { formatMoney } from '../../sim/core/money';
import { useSimEvents } from '../hooks/useSim';
import { Facts } from '../components/Facts';
import type { Destination } from '../../sim/systems/CitySystem';

const PLACES: { area: AreaId; what: string }[] = [
  { area: 'apartment', what: 'Home' },
  { area: 'grocery', what: 'Groceries and energy drinks' },
  { area: 'gearStore', what: 'Studio gear' },
  { area: 'cafe', what: 'Coffee and food' },
  { area: 'studio', what: 'Studio sessions, artists in the lounge' },
  { area: 'realty', what: 'Studios to rent or buy' },
  { area: 'office', what: 'An office for your companies' },
  { area: 'backRoom', what: 'A small club to rent or buy' },
  { area: 'velvet', what: 'A bigger club to rent or buy' },
  { area: 'grand', what: 'The biggest club in town' },
];

/** Where things are in Bayport, opening hours, and booking a Ryda. */
export function MapsApp({ sim, onError, onClose }: { sim: Simulation; onError: (msg: string) => void; onClose: () => void }) {
  useSimEvents(sim, ['minute', 'areaChanged', 'cashChanged', 'activityChanged', 'businessChanged', 'empireChanged']);
  const city = sim.city;
  const here = city.area();
  const site = sim.property.site();
  const nameOf = (area: AreaId) => {
    if (sim.property.isMine(area)) return sim.state.business.name;
    if (sim.club.isMine(area)) return sim.state.empire.club.name;
    return area === 'office' && sim.empire.active() ? sim.state.empire.name : AREAS[area].name;
  };
  // What's yours comes right after home.
  const yours: typeof PLACES = [
    ...(site ? [{ area: site.id, what: 'Your studio' }] : []),
    ...PLACES.filter((p) => p.area === 'office' && sim.empire.active()).map((p) => ({ ...p, what: 'Your office' })),
    ...PLACES.filter((p) => sim.club.isMine(p.area)).map((p) => ({ ...p, what: 'Your club' })),
  ];
  const places = [PLACES[0]!, ...yours, ...PLACES.slice(1).filter((p) => !yours.some((y) => y.area === p.area))];
  const destinations: { id: Destination; name: string }[] = [
    { id: 'home', name: 'Home' },
    ...(Object.keys(DISTRICTS) as DistrictId[]).map((d) => ({ id: d, name: DISTRICTS[d].name })),
  ];

  return (
    <div class="app">
      <section>
        <p class="maps-here">{nameOf(here)}</p>
        {!AREAS[here].outdoors && <p class="app-empty">{AREAS[here].district === 'strip' ? 'On' : 'In'} {DISTRICTS[AREAS[here].district].name}</p>}
      </section>

      <section>
        <h3 class="app-heading">Get a {BRANDS.rideshare}</h3>
        <ul class="rows">
          {destinations.map((d) => {
            const q = city.quote(d.id, 'ride');
            return (
              <li key={d.id} class="row">
                <span class="row-main">
                  <span class="row-title">{d.name}</span>
                  <span class="row-sub">{'error' in q ? q.error : `About ${q.minutes} min, pickup included`}</span>
                </span>
                <button class="order" disabled={'error' in q}
                  onClick={() => {
                    const r = sim.dispatch('travel', { to: d.id, mode: 'ride' });
                    if (!r.ok) onError(r.error);
                    else onClose();
                  }}>
                  {'error' in q ? 'Here' : formatMoney(q.price)}
                </button>
              </li>
            );
          })}
        </ul>
        <p class="app-empty">
          The bus is {formatMoney(TRANSIT.bus.fare)}, every {TRANSIT.bus.headway} minutes from 6:00 to midnight. Walking to the next district takes {TRANSIT.walk.minutes} minutes.
        </p>
      </section>

      <section>
        <h3 class="app-heading">Places</h3>
        <ul class="rows">
          {places.map((p) => {
            const open = city.isOpen(p.area);
            const hasHours = !!AREAS[p.area].hours;
            return (
              <li key={p.area} class="row">
                <span class="row-main">
                  <span class="row-title">{nameOf(p.area)}</span>
                  <Facts class="row-sub" items={[p.what, DISTRICTS[AREAS[p.area].district].name]} />
                </span>
                <span class={`row-time hours ${hasHours ? (open ? 'is-open' : 'is-closed') : ''}`}>
                  {hasHours && <><strong>{open ? 'Open' : 'Closed'}</strong><span>{city.hoursLabel(p.area)}</span></>}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
