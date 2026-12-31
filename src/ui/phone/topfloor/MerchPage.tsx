import { useState } from 'preact/hooks';
import { MERCH, MERCH_IDS, MERCH_RULES, type MerchId } from '../../../content/empire';
import { short } from '../../../sim/industry';
import { usePhoneBack } from '../back';
import { Tile } from '../beemi/parts';
import { Face, useDetailScroll } from '../industry/bits';
import { money } from '../roomboss/parts';
import { percent } from '../signhere/parts';
import { Choices, empire, Problem, whole, type PageProps } from './parts';

const signed = (c: number) => (c < 0 ? `−${money(-c)}` : money(c));
const tidy = (c: number) => Math.round(c / 100) * 100;

/** Order something with their name on it. */
export function MerchPage({ sim, run, personId, backTo, onBack }: PageProps & { personId: number }) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const { mgmt } = sim;
  const [item, setItem] = useState<MerchId>('tee');
  const [size, setSize] = useState<number>(MERCH_RULES.sizes[0]);
  const [picked, setPrice] = useState<number | null>(null);
  const p = mgmt.merchFor().find((x) => x.id === personId);
  if (!p) return <div class="app" ref={top}><p class="app-empty">They are not one of your artists any more.</p></div>;
  const def = MERCH[item];
  const price = picked !== null && def.prices.includes(picked) ? picked : def.fair;
  const cost = mgmt.merchCost(item, size);
  const [low, high] = mgmt.merchForecast(p, item, price);
  const profit = (n: number) => tidy(Math.min(size, n) * price * (1 - MERCH_RULES.artistShare) - cost);
  const blocked = mgmt.orderBlocker(p, item, size);
  return (
    <div class="app" ref={top}>
      <section class="ind-hero">
        <Face person={p} size={48} />
        <div class="ind-hero-text">
          <h3 class="ind-name">Merch for {p.name}</h3>
          <p class="ind-meta">{short(sim.industry.listeners(p))} listeners a month</p>
        </div>
      </section>
      <section>
        <h3 class="app-heading">What?</h3>
        <Choices label="Item" class="sh-two" value={item} onPick={setItem} options={MERCH_IDS.map((i) => ({ id: i, name: MERCH[i].name }))} />
      </section>
      <section>
        <h3 class="app-heading">Price</h3>
        <Choices label="Price" class="tf-cuts" value={price} onPick={setPrice} options={def.prices.map((x) => ({ id: x as number, name: money(x) }))} />
        <p class="app-empty">{p.name} gets {percent(MERCH_RULES.artistShare)} of every sale.</p>
      </section>
      <section>
        <h3 class="app-heading">How many?</h3>
        <Choices label="How many" class="tf-cuts" value={size} onPick={setSize} options={MERCH_RULES.sizes.map((x) => ({ id: x as number, name: x.toLocaleString('en-US') }))} />
        <p class="app-empty">About {low.toLocaleString('en-US')} to {high.toLocaleString('en-US')} people would buy one at this price. Bigger orders are cheaper per piece.</p>
      </section>
      <section>
        <div class="tiles sh-tiles sh-sum" role="group" aria-label="Your order">
          <Tile label="Left for you" value={profit(low) === profit(high) ? signed(profit(low)) : `${signed(profit(low))} to ${signed(profit(high))}`} />
          <Tile label="Cost" value={money(cost)} />
        </div>
        <button class="order sh-go" disabled={!!blocked} onClick={() => { if (run(sim.dispatch('orderMerch', { personId, item, size, price }))) onBack(); }}>Order for {money(cost)}</button>
        {blocked ? <Problem text={blocked} /> : <p class="app-empty">On sale in {MERCH_RULES.makeDays} days. It also sells at shows in your club. {whole(empire(sim).cash)} in the account.</p>}
      </section>
    </div>
  );
}
