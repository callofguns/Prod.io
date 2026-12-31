import { useState } from 'preact/hooks';
import { dollars, formatMoney } from '../../../sim/core/money';
import { MINUTES_PER_DAY, toCalendar } from '../../../sim/core/time';
import { BRANDS } from '../../../content/brands';
import { BOOKS, LABEL, type BookId } from '../../../content/label';
import { Facts } from '../../components/Facts';
import { Lcd } from '../../components/Lcd';
import { signedMoney, when } from '../format';
import { money, type TabProps } from '../roomboss/parts';
import { percent } from './parts';

const AMOUNTS = [500, 1_000, 5_000, 20_000].map(dollars);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PERIODS = [['this', 'This month'], ['last', 'Last month'], ['all', 'All time']] as const;
type Period = (typeof PERIODS)[number][0];

/** The company account: what's in it, what comes and goes, and what each artist got. */
export function MoneyTab({ sim, run }: TabProps) {
  const { label } = sim;
  const s = sim.state.label;
  const { totalMinutes: now } = sim.state.clock;
  const [way, setWay] = useState<'in' | 'out'>('in');
  const [period, setPeriod] = useState<Period>('this');
  const has = way === 'in' ? sim.state.player.cash : s.cash;
  const move = (amount: number) => run(sim.dispatch('moveLabelMoney', { amount: way === 'in' ? amount : -amount }));
  // Books belong to the day that just ended, like the statements on the 1st.
  const t = toCalendar(now - 1);
  const month = t.year * 12 + t.monthIndex;
  const { totals, profit } = label.profit(period === 'all' ? undefined : month - (period === 'last' ? 1 : 0));
  const lines = (Object.keys(BOOKS) as BookId[]).filter((id) => BOOKS[id].dir !== 0 && totals[id]);
  const owner = label.profit().totals.owner ?? 0;
  const wages = label.weeklyCosts();
  const last = s.statements.at(-1)?.month;
  const statements = s.statements.filter((x) => x.month === last);
  const recent = s.ledger.slice(-20).reverse();
  const today = toCalendar(now);
  const first = toCalendar(now + (32 - today.date) * MINUTES_PER_DAY).monthIndex;
  return (
    <>
      <section class="bank-balance">
        <Lcd text={formatMoney(s.cash)} class="bank-lcd" label={`${s.name}'s account`} />
        <p class="bank-week">Coming on {MONTHS[first]!.slice(0, 3)} 1: <span class="in">{formatMoney(label.pending())}</span></p>
        <p class="app-empty">Money from streams arrives on the 1st. Your artists get their share out of it.{wages > 0 && ` Pay for your team is ${money(wages)} every Monday.`}</p>
        {s.dry && <p class="rb-alert sh-dry">The label can't pay its bills. Nobody records and you can't plan releases until you put money in.</p>}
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
        <p class="app-empty">{way === 'in' ? `You have ${money(has)} yourself.` : 'Leave enough for recording, pay and the next campaign.'}</p>
      </section>

      <section>
        <h3 class="app-heading">Profit</h3>
        <div class="tabs" role="tablist" aria-label="Which months">
          {PERIODS.map(([id, name]) => <button key={id} role="tab" aria-selected={period === id} class="tab" onClick={() => setPeriod(id)}>{name}</button>)}
        </div>
        {lines.length === 0 ? <p class="app-empty">Nothing came in or went out.</p> : (
          <ul class="rows sh-books">
            {lines.map((id) => <li key={id} class="row"><span class="row-main"><span class="row-title">{BOOKS[id].name}</span></span><span class={`row-amount ${totals[id]! > 0 ? 'in' : ''}`}>{signedMoney(totals[id]!)}</span></li>)}
            <li class="row sh-total"><span class="row-main"><span class="row-title">{profit < 0 ? 'Loss' : 'Profit'}</span></span><span class={`row-amount ${profit < 0 ? 'sh-bad' : 'in'}`}>{signedMoney(profit)}</span></li>
          </ul>
        )}
        {period === 'all' && owner !== 0 && <p class="app-empty">{owner > 0 ? `You put ${money(owner)} of your own money in.` : `You took ${money(-owner)} out for yourself.`} That doesn't count as profit.</p>}
      </section>

      {statements.length > 0 && (
        <section>
          <h3 class="app-heading">Who got what <span class="count">{MONTHS[last! % 12]}</span></h3>
          <ul class="rows">
            {statements.map((x) => (
              <li key={x.contractId} class="row">
                <span class="row-main">
                  <span class="row-title">{x.artist}</span>
                  <Facts class="row-sub" items={[`Songs made ${money(x.received)}`, x.recouped > 0 && `${money(x.recouped)} paid back`]} />
                  {x.balance > 0 && <span class="row-sub">{money(x.balance)} left to pay back</span>}
                </span>
                <span class="row-amount">{money(x.paid)}</span>
              </li>
            ))}
          </ul>
          <p class="app-empty">On the right is what they were paid. The advance and other costs get paid back first.</p>
        </section>
      )}

      <section>
        <h3 class="app-heading">Latest</h3>
        <ul class="rows">
          {recent.map((x) => (
            <li key={x.id} class="row">
              <span class="row-main"><span class="row-title">{x.description}</span><span class="row-sub">{when(x.minute, now)}</span></span>
              <span class={`row-amount ${x.amount >= 0 ? 'in' : 'out'}`}>{signedMoney(x.amount)}</span>
            </li>
          ))}
        </ul>
        <p class="app-empty">{sim.distro.labelFee() > 0 ? `${BRANDS.royalties} keeps ${percent(LABEL.distribution)} for getting your songs everywhere and collecting the money.` : 'Your own distribution gets your songs everywhere, so nobody else takes a cut.'}</p>
      </section>
    </>
  );
}
