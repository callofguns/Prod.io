import { useEffect, useState } from 'preact/hooks';
import type { Session } from '../app/Session';
import type { Simulation } from '../sim/Simulation';
import { BRANDS } from '../content/brands';
import { PROPERTY, SITES, SITE_IDS, STAFF, type SiteId } from '../content/business';
import type { Tenure } from '../sim/systems/PropertySystem';
import type { Cents } from '../sim/core/money';
import { toCalendar } from '../sim/core/time';
import { useSimEvents } from './hooks/useSim';
import { Facts } from './components/Facts';
import { count, money } from './phone/roomboss/parts';

type Plan = { site: SiteId; how: Tenure } | 'leave';
const signed = (c: Cents) => (c < 0 ? `−${money(-c)}` : `+${money(c)}`);
const passersby = (traffic: number) => (traffic < 1 ? 'Quiet street' : traffic < 2 ? 'Busy street' : 'Everyone knows it');

/** The agency in the Arts District: rent, buy, move or leave. Nothing happens until you've seen what it costs. */
export function RealtyPanel({ session, onClose }: { session: Session; onClose: () => void }) {
  const { sim, bridge } = session;
  useSimEvents(sim, ['businessChanged', 'cashChanged']);
  const [plan, setPlan] = useState<Plan | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      e.preventDefault();
      if (plan) setPlan(null);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [plan]);

  return (
    <section class="menu learn realty chassis screws interactive" role="dialog" aria-modal="true" aria-labelledby="realty-title">
      {plan ? <Confirm key="confirm" sim={sim} plan={plan} onBack={() => setPlan(null)} onSign={() => {
        const r = plan === 'leave' ? sim.dispatch('leaveSite', {}) : sim.dispatch('takeSite', plan);
        if (!r.ok) return bridge.toast(r.error, 'bad');
        if (plan === 'leave') bridge.toast('You gave the studio up.', 'info');
        onClose();
      }} /> : <Offers key="offers" sim={sim} onPick={setPlan} onClose={onClose} />}
    </section>
  );
}

function Offers({ sim, onPick, onClose }: { sim: Simulation; onPick: (plan: Plan) => void; onClose: () => void }) {
  const { lease } = sim.state.business;
  return (
    <>
      <h2 id="realty-title" class="menu-title">{BRANDS.realty}</h2>
      <p class="menu-note">Every place is ready to record in. You have one studio at a time, and your equipment moves with you.</p>
      <ul class="courses">
        {SITE_IDS.map((id) => {
          const s = SITES[id];
          const here = lease?.site === id ? lease : null;
          return (
            <li key={id} class={`course realty-site ${here ? 'owned' : ''}`}>
              <div class="course-main">
                <span class="course-name">{s.name}</span>
                <Facts class="course-meta" items={[count(s.rooms, 'room'), passersby(s.traffic), `Space for ${s.rooms * STAFF.engineersPerRoom} engineers`]} />
                <span class="course-blurb">{s.blurb}</span>
              </div>
              <div class="realty-ways">
                {here && <span class="course-done">{here.tenure === 'own' ? 'You own this' : `You rent this, ${money(s.rent)} a week`}</span>}
                {!here && <button class="key wide" onClick={() => onPick({ site: id, how: 'rent' })}>Rent, {money(s.rent)} a week</button>}
                {here?.tenure !== 'own' && <button class="key wide light" onClick={() => onPick({ site: id, how: 'buy' })}>Buy, {money(s.price)}</button>}
                {here?.tenure !== 'own' && <button class="key wide light" onClick={() => onPick({ site: id, how: 'mortgage' })}>Mortgage, {money(sim.property.terms(id, 'mortgage').now)} down</button>}
              </div>
            </li>
          );
        })}
      </ul>
      <div class="menu-actions">
        <span class="menu-note">Balance {money(sim.state.player.cash)}</span>
        <span class="realty-end">
          {lease && <button class="key wide light" onClick={() => onPick('leave')}>{lease.tenure === 'own' ? 'Sell and leave' : 'End the lease'}</button>}
          <button class="key wide" autoFocus onClick={onClose}>Close <span class="cap">Esc</span></button>
        </span>
      </div>
    </>
  );
}

/** Exactly what is paid and what comes back, before you sign. */
function Confirm({ sim, plan, onBack, onSign }: { sim: Simulation; plan: Plan; onBack: () => void; onSign: () => void }) {
  const { property, bookings } = sim;
  const { lease } = sim.state.business;
  const old = lease ? SITES[lease.site] : null;
  const lines: { what: string; amount: Cents }[] = [];
  const then: string[] = [];
  let title = '';
  let blocked: string | null = null;

  if (plan !== 'leave') {
    const s = SITES[plan.site];
    const t = property.terms(plan.site, plan.how);
    title = `${plan.how === 'rent' ? 'Rent' : 'Buy'} ${s.name}`;
    lines.push({ what: plan.how === 'rent' ? `Deposit, ${PROPERTY.depositWeeks} weeks of rent` : plan.how === 'buy' ? 'Price' : `Down payment, ${PROPERTY.mortgage.down * 100}% of ${money(s.price)}`, amount: -t.now });
    if (plan.how === 'rent') then.push(`Rent is ${money(t.weekly)} every Monday. You get the deposit back when you leave.`);
    if (plan.how === 'buy') then.push(`No more rent. You can sell it again for the same price, minus a ${PROPERTY.sellingFee * 100}% fee.`);
    if (plan.how === 'mortgage') then.push(`You pay ${money(t.monthly)} on the 1st of each month for ${PROPERTY.mortgage.months / 12} years, at ${(t.apr * 100).toFixed(1)}% a year. No more rent.`);
    blocked = property.takeBlocker(plan.site, plan.how);
    if (old && old.id !== s.id) {
      then.push('Your equipment, team and reviews move with you. Bookings at the old place are cancelled.');
    }
    const extra = bookings.tooMany(s.rooms);
    if (extra.length > 0) {
      then.push(`There is only space for ${count(s.rooms * STAFF.engineersPerRoom, 'engineer')}, so ${extra.map((w) => w.name).join(' and ')} ${extra.length === 1 ? 'has' : 'have'} to go.`);
      const today = toCalendar(sim.state.clock.totalMinutes).day;
      const pay = extra.reduce((sum, w) => sum + bookings.owed(w, today), 0);
      if (pay > 0) lines.push({ what: `Last pay for ${count(extra.length, 'engineer')}`, amount: -pay });
    }
  } else if (old) {
    title = lease!.tenure === 'own' ? `Sell ${old.name}` : `Leave ${old.name}`;
    then.push('Bookings are cancelled. Your equipment goes into storage until you find a new place.');
    if (sim.state.business.staff.length > 0) then.push('Your team waits until you open the next place.');
    if (bookings.running().length > 0) blocked = 'Wait until the sessions in your studio are done.';
    else if (sim.state.player.cash + property.payout() < 0) blocked = 'Selling would not cover your mortgage.';
  }
  if (old && lease) {
    if (lease.tenure === 'rent') {
      lines.push({ what: `Deposit back, ${old.name}`, amount: lease.deposit });
      if (property.rentOwed() > 0) lines.push({ what: 'Rent since your last payment', amount: -property.rentOwed() });
    } else {
      lines.push({ what: `${old.name}, sold for ${money(old.price)} minus ${PROPERTY.sellingFee * 100}%`, amount: Math.round(old.price * (1 - PROPERTY.sellingFee)) });
      const owed = property.mortgage()?.balance ?? 0;
      if (owed > 0) lines.push({ what: 'Rest of your mortgage', amount: -owed });
    }
  }
  const total = lines.reduce((s, l) => s + l.amount, 0);

  return (
    <>
      <h2 id="realty-title" class="menu-title">{title}</h2>
      <dl class="realty-bill">
        {lines.map((l) => <div key={l.what}><dt>{l.what}</dt><dd>{signed(l.amount)}</dd></div>)}
        <div class="realty-total"><dt>{total < 0 ? 'You pay today' : 'You get today'}</dt><dd>{money(Math.abs(total))}</dd></div>
      </dl>
      {then.map((t) => <p key={t} class="menu-note">{t}</p>)}
      <div class="menu-actions">
        <button class="key wide light" onClick={onBack}>Back <span class="cap">Esc</span></button>
        <span class="menu-note realty-why">{blocked ?? `Balance ${money(sim.state.player.cash)}`}</span>
        <button class="key wide" disabled={!!blocked} onClick={onSign}>
          {plan === 'leave' ? (lease?.tenure === 'own' ? 'Sell it' : 'Give back the keys') : total < 0 ? `Sign and pay ${money(-total)}` : 'Sign'}
        </button>
      </div>
    </>
  );
}
