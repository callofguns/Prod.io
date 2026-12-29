import type { Simulation } from '../../../sim/Simulation';
import type { Placement } from '../../../sim/catalog';
import { formatMoney } from '../../../sim/core/money';
import { MINUTES_PER_DAY } from '../../../sim/core/time';
import { BRANDS } from '../../../content/brands';
import { TOPICS } from '../../../content/dms';
import { CREDITS } from '../../../content/relations';
import type { Run } from '../beathub/OfferCard';

/** They left your name off a song: what's waiting for you, and the three ways to fix it. */
export function CreditCard({ sim, p, run, onArtist }: { sim: Simulation; p: Placement; run: Run; onArtist: () => void }) {
  const active = sim.industry.person(p.artistId)?.active === true;
  const joined = sim.state.catalog.joinedAt !== null;
  const claiming = p.claimAt === null ? 0 : Math.max(1, Math.ceil((p.claimAt - sim.state.clock.totalMinutes) / MINUTES_PER_DAY));
  const [soon, late] = CREDITS.claimDays;
  return (
    <section class="rel-missing">
      <h3 class="app-heading">Your name is missing</h3>
      <p class="app-empty">
        {p.artist} didn't credit you as the producer. {joined
          ? p.held >= 1 ? `${BRANDS.royalties} is holding ${formatMoney(Math.floor(p.held))} for you until your name is on it.` : `${BRANDS.royalties} holds what it earns you until your name is on it.`
          : `Fix it and join ${BRANDS.royalties} to be paid for the plays.`}
      </p>
      {claiming > 0 && <p class="rel-claim">Your claim is being checked. {claiming === 1 ? 'About a day left.' : `About ${claiming} days left.`}</p>}
      <ul class="rows">
        {active && (
          <li class={`row ${p.refused ? 'rel-closed' : ''}`}>
            <span class="row-main">
              <span class="row-title">Write to them</span>
              <span class="row-sub">{p.refused
                ? 'They said no, and they are done talking about it.'
                : `Free. Open your ${BRANDS.social} DMs with ${p.artist} and pick "${TOPICS.credit.label}".`}</span>
            </span>
          </li>
        )}
        {claiming === 0 && (
          <li class="row">
            <span class="row-main">
              <span class="row-title">File a claim</span>
              <span class="row-sub">{joined ? `Always works, in ${soon} to ${late} days.${active ? " They won't like it." : ''}` : `Join ${BRANDS.royalties} first, under Songs.`}</span>
            </span>
            <button class="order quiet" disabled={!joined} onClick={() => run(sim.dispatch('fileClaim', { placementId: p.id }))}>{formatMoney(CREDITS.claimFee).replace('.00', '')}</button>
          </li>
        )}
        {active && (
          <li class="row">
            <span class="row-main">
              <span class="row-title">Call them out</span>
              <span class="row-sub">Post about it on {BRANDS.microblog}, from their page. It often works, and it can start a fight.</span>
            </span>
            <button class="order quiet" onClick={onArtist}>Their page</button>
          </li>
        )}
      </ul>
    </section>
  );
}
