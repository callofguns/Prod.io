import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import type { Offer } from '../../../sim/core/state';
import { limitOf, type Placement } from '../../../sim/catalog';
import { formatMoney, type Cents } from '../../../sim/core/money';
import { EXCLUSIVES, leaseInText, type LeaseTier } from '../../../content/beathub';
import { DEALS, DEAL_IDS, STREAM_LIMITS, type DealId } from '../../../content/royalties';
import { Facts } from '../../components/Facts';

export type Run = (r: { ok: true } | { ok: false; error: string }) => boolean;

const money = (c: Cents) => formatMoney(c).replace('.00', '');
export const until = (minute: number, now: number) => {
  const h = Math.max(0, Math.round((minute - now) / 60));
  return h >= 24 ? `${Math.round(h / 24)} d` : `${h} h`;
};
export const percent = (share: number) => `${Math.round(share * 1000) / 10}%`;

/** Pick a deal (cash against royalty), then accept, counter or decline. */
function DealTable({ sim, offer, run, declineLabel }: { sim: Simulation; offer: Offer; run: Run; declineLabel: string | null }) {
  const [deal, setDeal] = useState<DealId>('balanced');
  const [countering, setCountering] = useState(false);
  const hub = sim.beathub;
  const fee = Math.round(hub.dealAmount(offer, deal) * hub.plan().fee);

  if (offer.status === 'countered') {
    return <p class="app-empty">You asked for {money(offer.counter!)} and {percent(DEALS[offer.deal ?? 'balanced'].royalty)} of what the song earns. Waiting for a reply.</p>;
  }
  return (
    <>
      <div class="deal-options" role="radiogroup" aria-label="Deal">
        {DEAL_IDS.map((id) => (
          <button key={id} role="radio" aria-checked={deal === id} class="deal-option" onClick={() => setDeal(id)}>
            <span class="deal-name">{DEALS[id].name}</span>
            <span class="deal-cash">{money(hub.dealAmount(offer, id))}</span>
            <span class="deal-share">{percent(DEALS[id].royalty)} royalty</span>
          </button>
        ))}
      </div>
      <p class="app-empty">The royalty is your share of everything the song earns.{fee > 0 && ` You keep ${formatMoney(hub.dealAmount(offer, deal) - fee)} after the store's fee.`}</p>
      {countering ? (
        <div class="counter">
          <p class="app-empty">Ask for more cash. The higher you go, the more likely they walk; your Business skill helps.</p>
          <div class="offer-actions">
            {EXCLUSIVES.counterSteps.map((raise) => {
              const amount = hub.counterAmount(offer, raise, deal);
              return (
                <button key={raise} class="order quiet" onClick={() => { run(sim.dispatch('counterOffer', { offerId: offer.id, raise, deal })); setCountering(false); }}>
                  {money(amount)}
                  <span class="odds">{Math.round(hub.counterOdds(offer, amount, deal) * 100)}% likely</span>
                </button>
              );
            })}
            <button class="ghost-button" onClick={() => setCountering(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div class="offer-actions">
          <button class="order" onClick={() => run(sim.dispatch('acceptOffer', { offerId: offer.id, deal }))}>Accept</button>
          <button class="ghost-button" disabled={offer.counter !== null} title={offer.counter !== null ? 'You can only counter once.' : undefined}
            onClick={() => setCountering(true)}>Counter</button>
          {declineLabel && <button class="ghost-button" onClick={() => run(sim.dispatch('declineOffer', { offerId: offer.id }))}>{declineLabel}</button>}
        </div>
      )}
    </>
  );
}

/** Someone wants to buy a beat outright. */
export function OfferCard({ sim, offer, run }: { sim: Simulation; offer: Offer; run: Run }) {
  const beat = sim.beathub.beat(offer.beatId);
  return (
    <li class="offer">
      <p class="offer-who">{offer.buyer} wants "{beat?.title}"</p>
      {offer.status === 'open' && <p class="offer-when">Expires in {until(offer.expiresAt, sim.state.clock.totalMinutes)}</p>}
      <DealTable sim={sim} offer={offer} run={run} declineLabel="Decline" />
    </li>
  );
}

/** A song outgrew its lease: sell a bigger license, sell the beat outright, or have the song taken down. */
export function LimitCard({ sim, placement: p, run }: { sim: Simulation; placement: Placement; run: Run }) {
  const [confirming, setConfirming] = useState(false);
  const upgrade = sim.catalog.upgrade(p);
  if (!upgrade || !p.overLimit) return null;
  const offer = sim.catalog.buyout(p);
  const beat = sim.beathub.beat(p.beatId);
  const covers = STREAM_LIMITS[upgrade.tier];
  return (
    <div class="offer">
      <p class="offer-who">"{p.title}" outgrew its license</p>
      <Facts class="offer-when" items={[p.artist, `${p.streams.toLocaleString('en-US')} streams`, `Comes down in ${until(p.overLimit.until, sim.state.clock.totalMinutes)}`]} />
      <p class="app-empty">The {leaseInText(p.tier as LeaseTier)} on "{beat?.title}" only covers {limitOf(p)!.toLocaleString('en-US')} streams.</p>
      <div class="limit-way">
        <span class="row-main">
          <span class="row-title">Sell the {leaseInText(upgrade.tier)}</span>
          <span class="row-sub">{covers ? `Up to ${covers.toLocaleString('en-US')} streams.` : 'No stream limit.'} The beat stays yours.</span>
        </span>
        <button class="order quiet" onClick={() => run(sim.dispatch('sellLicense', { placementId: p.id }))}>{money(upgrade.price)}</button>
      </div>
      {offer ? (
        <>
          <p class="limit-or">Or sell the beat outright</p>
          <DealTable sim={sim} offer={offer} run={run} declineLabel={null} />
        </>
      ) : <p class="app-empty">{sim.beathub.listing(p.beatId)?.status === 'soldExclusive' ? 'The exclusive on this beat is already sold.' : 'They no longer want to buy the beat outright.'}</p>}
      {confirming ? (
        <div class="offer-actions">
          <button class="ghost-button danger-link" onClick={() => run(sim.dispatch('pullSong', { placementId: p.id }))}>Take it down for good</button>
          <button class="ghost-button" onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      ) : <button class="link-button danger-link" onClick={() => setConfirming(true)}>Refuse and take the song down</button>}
    </div>
  );
}
