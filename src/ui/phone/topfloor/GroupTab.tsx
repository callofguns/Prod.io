import { useState } from 'preact/hooks';
import { BRANDS } from '../../../content/brands';
import { COMPANIES, COMPANY_IDS, GROUP, UNIT_NAMES } from '../../../content/empire';
import { dollars, formatMoney } from '../../../sim/core/money';
import type { Alert } from '../../../sim/systems/EmpireSystem';
import { Icon } from '../../components/Icon';
import { Lcd } from '../../components/Lcd';
import { PhoneInput } from '../../components/PhoneInput';
import { signedMoney } from '../format';
import { count, money } from '../roomboss/parts';
import { Confirm, empire, Problem, type EmpireTab, type TabBody } from './parts';

const AMOUNTS = [1_000, 5_000, 25_000, 100_000].map(dollars);
const profit = (c: number) => signedMoney(Math.round(c / 100) * 100).replace('.00', '');
const TAB_OF: Partial<Record<Alert['unit'], EmpireTab>> = { distro: 'distro', publishing: 'deals', mgmt: 'artists', club: 'club' };

/** The dashboard: money, what needs you, how every business does, and who runs it. */
export function GroupTab({ sim, run, go, onTab, onOpenApp }: TabBody) {
  const s = empire(sim);
  const [name, setName] = useState<string | null>(null);
  const [way, setWay] = useState<'in' | 'out'>('in');
  const [last, setLast] = useState(false);
  const has = way === 'in' ? sim.state.player.cash : s.cash;
  const move = (amount: number) => run(sim.dispatch('moveGroupMoney', { amount: way === 'in' ? amount : -amount }));
  const month = sim.empire.thisMonth() - (last ? 1 : 0);
  const results = sim.empire.results(month);
  const alerts = sim.empire.alerts();
  const open = (a: Alert) => (a.unit === 'label' ? onOpenApp('signhere') : a.unit === 'studio' ? onOpenApp('roomboss') : onTab(TAB_OF[a.unit] ?? 'group'));

  const rows: { id: string; name: string; profit: number; sub?: string | undefined }[] = [
    { id: 'group', name: UNIT_NAMES.group, profit: results.group.profit, sub: sim.directors.of('label') ? 'Office and label head' : 'Office rent' },
    ...COMPANY_IDS.filter((c) => sim.empire.runs(c) || results[c].in + results[c].out > 0).map((c) => ({ id: c, name: c === 'club' && sim.club.site() ? s.club.name : UNIT_NAMES[c], profit: results[c].profit })),
  ];
  const total = rows.reduce((t, r) => t + r.profit, 0);
  const others: typeof rows = [];
  if (sim.label.active()) others.push({ id: 'label', name: sim.state.label.name, profit: sim.label.profit(month).profit, sub: 'Has its own account' });
  if (sim.property.site() && !last) {
    const week = sim.bookings.week();
    others.push({ id: 'studio', name: sim.state.business.name, profit: week.income - week.costs, sub: 'The last 7 days, on your own account' });
  }
  const row = (r: (typeof rows)[number]) => (
    <li key={r.id} class="row">
      <span class="row-main"><span class="row-title">{r.name}</span>{r.sub && <span class="row-sub">{r.sub}</span>}</span>
      <span class={`row-amount ${r.profit > 0 ? 'in' : r.profit < 0 ? 'sh-bad' : ''}`}>{profit(r.profit)}</span>
    </li>
  );
  const missing = (['distro', 'publishing', 'mgmt'] as const).filter((c) => !sim.empire.runs(c));

  return (
    <>
      <section class="bank-balance">
        {name === null ? (
          <div class="rb-name">
            <p class="detail-title">{s.name}</p>
            <button class="link-button" onClick={() => setName(s.name)}>Rename</button>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); if (run(sim.dispatch('renameGroup', { name }))) setName(null); }}>
            <PhoneInput label="Group name" value={name} maxLength={GROUP.nameMax} onChange={setName}>
              <button type="submit" class="order quiet" disabled={!name.trim()}>Save</button>
            </PhoneInput>
          </form>
        )}
        <Lcd text={formatMoney(s.cash)} class="bank-lcd tf-lcd" label={`${s.name}'s account`} />
        <p class="bank-week">Fixed costs <span>{money(sim.empire.weeklyCosts())}</span> every Monday</p>
      </section>

      {!s.office && (
        <section class="sh-card sh-card-alert">
          <p class="sh-card-title">No office</p>
          <p class="sh-quote">Your companies go on, but you can't start new ones or have directors.</p>
          <button class="order sh-go" disabled={!!sim.empire.openBlocker(0)} onClick={() => run(sim.dispatch('openGroup', { name: s.name, money: 0 }))}>Rent it again for {money(sim.empire.openingCost())}</button>
          <Problem text={sim.empire.openBlocker(0)} />
        </section>
      )}

      <section>
        <h3 class="app-heading">Needs you</h3>
        {alerts.length === 0 ? <p class="app-empty">Nothing. Everybody is busy and nobody is angry.</p> : (
          <ul class="rows">
            {alerts.map((a) => (
              <li key={a.unit + a.text}>
                {a.unit === 'group' ? <span class="row"><span class="row-main"><span class="row-title sh-bad">{a.text}</span></span></span> : (
                  <button class="row row-button tf-alert" onClick={() => open(a)}>
                    <span class="row-main"><span class={`row-title ${a.bad ? 'sh-bad' : ''}`}>{a.text}</span></span>
                    <Icon name="right" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 class="app-heading">Your businesses</h3>
        <div class="tabs" role="tablist" aria-label="Which month">
          <button role="tab" aria-selected={!last} class="tab" onClick={() => setLast(false)}>This month</button>
          <button role="tab" aria-selected={last} class="tab" onClick={() => setLast(true)}>Last month</button>
        </div>
        <ul class="rows sh-books">
          {rows.map(row)}
          <li class="row sh-total"><span class="row-main"><span class="row-title">{s.name}</span></span><span class={`row-amount ${total < 0 ? 'sh-bad' : total > 0 ? 'in' : ''}`}>{profit(total)}</span></li>
          {others.map(row)}
        </ul>
        <button class="link-button tf-more" onClick={() => go({ page: 'books' })}>See every payment</button>
      </section>

      <section>
        <h3 class="app-heading">Move money</h3>
        <div class="tabs" role="tablist" aria-label="Which way">
          <button role="tab" aria-selected={way === 'in'} class="tab" onClick={() => setWay('in')}>Put in</button>
          <button role="tab" aria-selected={way === 'out'} class="tab" onClick={() => setWay('out')}>Take out</button>
        </div>
        <div class="sh-amounts">
          {AMOUNTS.map((a) => <button key={a} class="order quiet" disabled={has < a} onClick={() => move(a)}>{money(a)}</button>)}
          {way === 'out' && <button class="order quiet" disabled={has <= 0} onClick={() => move(has)}>Everything</button>}
        </div>
        <p class="app-empty">{way === 'in' ? `You have ${money(has)} yourself.` : 'Leave enough for Monday.'}</p>
      </section>

      {s.office && (
        <section>
          <h3 class="app-heading">Directors</h3>
          <button class="row row-button" onClick={() => go({ page: 'people' })}>
            <span class="row-main">
              <span class="row-title">{s.directors.length === 0 ? 'Nobody yet' : count(s.directors.length, 'director')}</span>
              <span class="row-sub">{s.directors.length === 0 ? 'Hire people who run a company for you.' : s.directors.map((d) => d.name).join(', ')}</span>
            </span>
            <Icon name="right" />
          </button>
        </section>
      )}

      {(missing.length > 0 || !sim.club.site()) && (
        <section>
          <h3 class="app-heading">Start something new</h3>
          <ul class="rows">
            {missing.map((c) => {
              const blocked = sim.empire.startBlocker(c);
              return (
                <li key={c} class="row">
                  <span class="row-main"><span class="row-title">{COMPANIES[c].name}</span><span class="row-sub">{COMPANIES[c].what}</span></span>
                  <button class="order quiet" disabled={!!blocked} title={blocked ?? undefined} onClick={() => run(sim.dispatch('startCompany', { company: c }))}>{money(COMPANIES[c].setup)}</button>
                </li>
              );
            })}
            {!sim.club.site() && (
              <li class="row">
                <span class="row-main"><span class="row-title">{COMPANIES.club.name}</span><span class="row-sub">{COMPANIES.club.what}</span></span>
                <button class="order quiet" onClick={() => onTab('club')}>Look</button>
              </li>
            )}
          </ul>
        </section>
      )}

      {s.office && (
        <section>
          <Confirm label="Give up the office" text={`You get ${money(s.deposit)} back. Your companies go on, but your directors leave.`} yes="Give it up" onYes={() => run(sim.dispatch('closeOffice', {}))} />
          <p class="app-empty">{BRANDS.tower}, {money(GROUP.rent)} a week.</p>
        </section>
      )}
    </>
  );
}
