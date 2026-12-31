import { useState } from 'preact/hooks';
import { BRANDS } from '../../../content/brands';
import { COMPANIES, COMPANY_IDS, GROUP } from '../../../content/empire';
import { PhoneInput } from '../../components/PhoneInput';
import { money, type TabProps } from '../roomboss/parts';
import { Choices, empire } from './parts';

/** Rent the office: a name and the first money for everything that comes after. */
export function StartGroup({ sim, run }: TabProps) {
  const { cash } = sim.state.player;
  const [name, setName] = useState(empire(sim).name);
  const cost = sim.empire.openingCost();
  const affordable = GROUP.startMoney.filter((m) => cash >= m + cost);
  const [picked, setPicked] = useState<number | null>(null);
  const start = picked ?? affordable.find((m) => m === GROUP.startMoney[1]) ?? affordable[0] ?? GROUP.startMoney[0]!;
  const away = sim.city.district() !== 'downtown';
  const total = start + cost;
  return (
    <div class="app">
      <section class="rb-intro">
        <p class="detail-title">Open a headquarters</p>
        <p class="app-empty">The top floor of {BRANDS.tower} is free. From there you can run more than a studio and a label. All new companies share one account.</p>
        {away && <p class="app-empty sh-block">Come by {BRANDS.tower} Downtown to sign for the office.</p>}
      </section>
      <section>
        <h3 class="app-heading">What you can do there</h3>
        <ul class="rows">
          {COMPANY_IDS.map((id) => (
            <li key={id} class="row">
              <span class="row-main"><span class="row-title">{COMPANIES[id].name}</span><span class="row-sub">{COMPANIES[id].what}</span></span>
              <span class="row-amount">{COMPANIES[id].setup > 0 ? money(COMPANIES[id].setup) : 'Rent'}</span>
            </li>
          ))}
        </ul>
      </section>
      {!away && (
        <>
          <section>
            <h3 class="app-heading">Name</h3>
            <PhoneInput label="Group name" value={name} maxLength={GROUP.nameMax} onChange={setName} />
          </section>
          <section>
            <h3 class="app-heading">Money to start with</h3>
            <Choices label="Money to start with" class="sh-two" value={start} onPick={setPicked} options={GROUP.startMoney.map((m) => ({ id: m as number, name: money(m), off: cash < m + cost }))} />
            <p class="app-empty">It goes into the group's account. You can move money in and out any time.</p>
          </section>
          <section>
            <button class="order sh-go" disabled={!name.trim() || cash < total} onClick={() => run(sim.dispatch('openGroup', { name, money: start }))}>Open for {money(total)}</button>
            <p class="app-empty">{cash < total ? `You have ${money(cash)}. ` : ''}That is {money(GROUP.registerFee)} for the city, {money(GROUP.rent * GROUP.depositWeeks)} deposit and your {money(start)}. Rent is {money(GROUP.rent)} every Monday.</p>
          </section>
        </>
      )}
    </div>
  );
}
