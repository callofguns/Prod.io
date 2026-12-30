import { useState } from 'preact/hooks';
import { LABEL } from '../../../content/label';
import { PhoneInput } from '../../components/PhoneInput';
import { money, type TabProps } from '../roomboss/parts';

/** Register the company: a name and its first money. */
export function StartLabel({ sim, run }: TabProps) {
  const blocked = sim.label.foundBlocker();
  const { cash } = sim.state.player;
  const [name, setName] = useState(sim.state.label.name);
  const affordable = LABEL.startMoney.filter((m) => cash >= m + LABEL.registerFee);
  const [picked, setPicked] = useState<number | null>(null);
  const start = picked ?? affordable.find((m) => m === LABEL.startMoney[1]) ?? affordable[0] ?? LABEL.startMoney[0]!;
  const total = start + LABEL.registerFee;
  return (
    <div class="app">
      <section class="rb-intro">
        <p class="detail-title">Start your own label</p>
        <p class="app-empty">Sign artists, put out their songs and keep a part of what they earn. You pay them up front, so it takes a while before a new name makes money.</p>
        {blocked && <p class="app-empty sh-block">{blocked}</p>}
      </section>
      {!blocked && (
        <>
          <section>
            <h3 class="app-heading">Name</h3>
            <PhoneInput label="Label name" value={name} maxLength={LABEL.nameMax} onChange={setName} />
          </section>
          <section>
            <h3 class="app-heading">Money to start with</h3>
            <div class="sh-two" role="radiogroup" aria-label="Money to start with">
              {LABEL.startMoney.map((m) => (
                <button key={m} role="radio" aria-checked={m === start} class="deal-option" disabled={cash < m + LABEL.registerFee} onClick={() => setPicked(m)}>
                  <span class="deal-cash">{money(m)}</span>
                </button>
              ))}
            </div>
            <p class="app-empty">It goes into the label's own account and pays for artists, recording and campaigns. You can move money in and out any time.</p>
          </section>
          <section>
            <button class="order sh-go" disabled={!name.trim() || cash < total} onClick={() => run(sim.dispatch('foundLabel', { name, money: start }))}>Register for {money(total)}</button>
            <p class="app-empty">{cash < total ? `You have ${money(cash)}.` : `${money(LABEL.registerFee)} for the city, the rest is your label's.`}</p>
          </section>
        </>
      )}
    </div>
  );
}
