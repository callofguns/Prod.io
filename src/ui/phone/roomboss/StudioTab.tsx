import { useState } from 'preact/hooks';
import { EQUIPMENT, EQUIPMENT_SLOTS, SITES, STAFF, type EquipmentSlot } from '../../../content/business';
import { BRANDS } from '../../../content/brands';
import { DISTRICTS } from '../../../content/city';
import { Facts } from '../../components/Facts';
import { PhoneInput } from '../../components/PhoneInput';
import { Level, count, money, type TabProps } from './parts';

/** The place itself: how it sounds, what's in it, and what it costs you. */
export function StudioTab({ sim, run }: TabProps) {
  const { property, bookings } = sim;
  const b = sim.state.business;
  const lease = b.lease!;
  const site = SITES[lease.site];
  const sound = property.sound();
  const mortgage = property.mortgage();
  const [name, setName] = useState<string | null>(null);
  const wages = b.staff.reduce((s, w) => s + w.wage, 0);
  const session = property.sessionQuality();

  return (
    <>
      <section>
        {name === null ? (
          <div class="rb-name">
            <p class="detail-title">{b.name}</p>
            <button class="link-button" onClick={() => setName(b.name)}>Rename</button>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); if (run(sim.dispatch('renameStudio', { name }))) setName(null); }}>
            <PhoneInput label="Studio name" value={name} maxLength={28} onChange={setName}>
              <button type="submit" class="order quiet" disabled={!name.trim()}>Save</button>
            </PhoneInput>
          </form>
        )}
        <Facts class="row-sub" items={[site.name, count(site.rooms, 'room'), lease.tenure === 'own' ? 'You own it' : 'Rented']} />
      </section>

      <section>
        <div class="rb-sound">
          <h3 class="app-heading">Sound</h3>
          <span class="skill-level">{sound}</span>
        </div>
        <Level label="How good the studio sounds" value={sound} />
        <p class="app-empty">Better sound brings bigger artists, better reviews and a higher price.{session > 0 && ` Your own sessions here come out up to ${session} points better.`}</p>
      </section>

      <section>
        <h3 class="app-heading">Equipment</h3>
        <ul class="rows">
          {EQUIPMENT_SLOTS.map((slot) => <Equipment key={slot} sim={sim} run={run} slot={slot} />)}
        </ul>
      </section>

      <section>
        <h3 class="app-heading">Costs</h3>
        <ul class="rows">
          {lease.tenure === 'rent' && <Cost what="Rent" when="Every Monday" amount={money(site.rent)} />}
          {b.staff.length > 0 && <Cost what={`Pay for ${count(b.staff.length, 'person', 'people')}`} when="Every Monday" amount={money(wages)} />}
          {mortgage && <Cost what="Mortgage" when={`On the 1st, ${money(mortgage.balance)} left`} amount={money(mortgage.minMonthlyPayment)} />}
          {bookings.weeklyCosts() === 0 && !mortgage && <li class="row"><span class="row-main"><span class="row-sub">Nothing. The place is yours and nobody works here.</span></span></li>}
        </ul>
        <p class="app-empty">To move, buy or leave, go to {BRANDS.realty} in the {DISTRICTS.arts.name}. {b.staff.length === 0 && `There is space for ${site.rooms * STAFF.engineersPerRoom} engineers here.`}</p>
      </section>
    </>
  );
}

const Cost = ({ what, when, amount }: { what: string; when: string; amount: string }) => (
  <li class="row">
    <span class="row-main"><span class="row-title">{what}</span><span class="row-sub">{when}</span></span>
    <span class="row-amount">{amount}</span>
  </li>
);

function Equipment({ sim, run, slot }: TabProps & { slot: EquipmentSlot }) {
  const { property } = sim;
  const b = sim.state.business;
  const { name, levels } = EQUIPMENT[slot];
  const at = b.equipment[slot];
  const next = property.next(slot);
  const broken = b.broken.includes(slot);
  const poor = next !== null && sim.state.player.cash < next.price;
  return (
    <li class="rb-gear">
      <div class="rb-gear-head">
        <span class="row-title">{name}</span>
        <span class="rb-pips" aria-label={`Level ${at} of ${levels.length - 1}`}>
          {levels.slice(1).map((l, i) => <span key={l.name} class={i < at ? (broken && i === at - 1 ? 'rb-pip-broken' : 'rb-pip-on') : ''} />)}
        </span>
      </div>
      <p class="row-sub">{levels[at]!.name}</p>
      {broken && (
        <div class="rb-line">
          <span class="rb-broken">Broken. It sounds worse until you fix it.</span>
          <button class="order quiet" onClick={() => run(sim.dispatch('repairEquipment', { slot }))}>Repair for {money(property.repairCost(slot))}</button>
        </div>
      )}
      {next ? (
        <div class="rb-line">
          <span class="row-main"><span class="rb-next">{next.name}</span><span class="row-sub">+{next.sound - levels[at]!.sound} sound</span></span>
          <button class="order quiet" disabled={poor} title={poor ? 'Not enough money.' : undefined} onClick={() => run(sim.dispatch('buyEquipment', { slot }))}>{money(next.price)}</button>
        </div>
      ) : <p class="row-sub rb-good">The best there is.</p>}
    </li>
  );
}
