import { UNIT_NAMES } from '../../../content/empire';
import { Facts } from '../../components/Facts';
import { usePhoneBack } from '../back';
import { signedMoney, when } from '../format';
import { useDetailScroll } from '../industry/bits';
import { empire, type PageProps } from './parts';

/** Everything that went in and out of the group's account. */
export function BooksPage({ sim, backTo, onBack }: PageProps) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const now = sim.state.clock.totalMinutes;
  return (
    <div class="app" ref={top}>
      <section>
        <p class="detail-title">Every payment</p>
        <ul class="rows">
          {empire(sim).ledger.slice(-60).reverse().map((x) => (
            <li key={x.id} class="row">
              <span class="row-main"><span class="row-title">{x.description}</span><Facts class="row-sub" items={[UNIT_NAMES[x.unit], when(x.minute, now)]} /></span>
              <span class={`row-amount ${x.amount >= 0 ? 'in' : 'out'}`}>{signedMoney(x.amount)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
