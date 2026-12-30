import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import type { Beat, Listing } from '../../../sim/core/state';
import { formatMoney } from '../../../sim/core/money';
import { MINUTES_PER_DAY, formatClock, toCalendar } from '../../../sim/core/time';
import { EXCLUSIVES, LEASES, LEASE_TIERS, PLANS, PROMOTIONS } from '../../../content/beathub';
import { GENRES, keyLabel, type GenreId } from '../../../content/music';
import { useSimEvents } from '../../hooks/useSim';
import { BRANDS } from '../../../content/brands';
import { RevenueChart } from './RevenueChart';
import { PriceStepper } from './PriceStepper';
import { LimitCard, OfferCard, type Run, until } from './OfferCard';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { usePhoneBack } from '../back';
import { PackMaker, PacksTab } from './PacksTab';

type Tab = 'store' | 'packs' | 'offers' | 'trends' | 'account';

const compact = (n: number) => (n >= 10_000 ? `${(n / 1000).toFixed(1).replace('.0', '')}K` : n.toLocaleString('en-US'));

function Grade({ beat }: { beat: Beat }) {
  return <span class={`grade grade-${beat.quality.grade} mini`} aria-label={`Grade ${beat.quality.grade}`}>{beat.quality.grade}</span>;
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div class="tile">
      <span class="tile-label">{label}</span>
      <span class="tile-value">{value}</span>
    </div>
  );
}

// ---------- Store ----------

function StoreTab({ sim, onOpen, run }: { sim: Simulation; onOpen: (beatId: number) => void; run: Run }) {
  const hub = sim.beathub;
  const store = sim.state.beathub;
  const week = hub.totals(7);
  const plan = hub.plan();
  const now = sim.state.clock.totalMinutes;
  const active = hub.active();
  const beats = sim.state.studio.beats;
  // A beat you used in a session belongs to that song, so it can't go back in the store.
  const used = sim.state.relations.collabs.filter((c) => hub.beat(c.beatId)).reverse();
  const listable = beats.filter((b) => {
    const l = hub.listing(b.id);
    return (!l || l.status === 'unlisted') && !used.some((c) => c.beatId === b.id);
  }).reverse();
  const sold = store.listings.filter((l) => l.status === 'soldExclusive');

  return (
    <div class="app">
      <section>
        <div class="tiles" role="group" aria-label="Last 7 days">
          <Tile label="Earned this week" value={formatMoney(week.revenue).replace('.00', '')} />
          <Tile label="Sales" value={compact(week.sales)} />
          <Tile label="Plays" value={compact(week.plays)} />
        </div>
      </section>

      <RevenueChart points={hub.recentDays(14)} todayDay={toCalendar(now).day} />

      <section>
        <h3 class="app-heading">Listed <span class="count">{active.length}{Number.isFinite(plan.maxListings) ? ` of ${plan.maxListings}` : ''}</span></h3>
        {active.length === 0 ? <p class="app-empty">Nothing listed yet. Pick a finished beat below.</p> : (
          <ul class="rows">
            {active.map((l) => {
              const beat = hub.beat(l.beatId)!;
              return (
                <li key={l.beatId}>
                  <button class="row row-button" onClick={() => onOpen(l.beatId)}>
                    <Grade beat={beat} />
                    <span class="row-main">
                      <span class="row-title">{beat.title}</span>
                      <Facts class="row-sub" items={[`${compact(l.plays)} plays`, `${l.sales} sale${l.sales === 1 ? '' : 's'}`]} />
                    </span>
                    {(l.promotedUntil ?? 0) > now && <span class="badge">Promoted</span>}
                    <span class="row-amount">{formatMoney(l.revenue).replace('.00', '')}</span>
                    <Icon name="right" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h3 class="app-heading">Ready to list</h3>
        {listable.length === 0 ? <p class="app-empty">Finish beats at your computer and they'll show up here.</p> : (
          <ul class="rows">
            {listable.map((b) => {
              const blocked = hub.listBlocker(b.id);
              return (
                <li key={b.id} class="row">
                  <Grade beat={b} />
                  <span class="row-main">
                    <span class="row-title">{b.title}</span>
                    <Facts class="row-sub" items={[GENRES[b.settings.genre].name, `${b.settings.bpm} BPM`, `Score ${b.quality.score}`]} />
                  </span>
                  <button data-tut="hub-list" class="order quiet" disabled={!!blocked} title={blocked ?? undefined}
                    onClick={() => run(sim.dispatch('listBeat', { beatId: b.id }))}>List</button>
                </li>
              );
            })}
          </ul>
        )}
        {active.length >= plan.maxListings && <p class="app-empty">The Free plan lists up to {PLANS.free.maxListings} beats. Unlist one, or go Pro under Account.</p>}
      </section>

      {store.sales.length > 0 && (
        <section>
          <h3 class="app-heading">Recent sales</h3>
          <ul class="rows">
            {[...store.sales].reverse().slice(0, 5).map((sale) => (
              <li key={sale.id} class="row">
                <span class="row-main">
                  <span class="row-title">{hub.beat(sale.beatId)?.title ?? 'Beat'}</span>
                  <Facts class="row-sub" items={[
                    sale.buyer, sale.tier === 'exclusive' ? 'Exclusive' : LEASES[sale.tier].name,
                    sale.via && `via ${sale.via === 'viewtube' ? BRANDS.video : BRANDS.social}`,
                  ]} />
                </span>
                <span class="row-amount in">{formatMoney(sale.gross - sale.fee)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {used.length > 0 && (
        <section>
          <h3 class="app-heading">Used in your songs</h3>
          <ul class="rows">
            {used.map((c) => (
              <li key={c.id} class="row">
                <Grade beat={hub.beat(c.beatId)!} />
                <span class="row-main">
                  <span class="row-title">{hub.beat(c.beatId)!.title}</span>
                  <span class="row-sub">On "{c.title}" with {c.artist}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sold.length > 0 && (
        <section>
          <h3 class="app-heading">Sold exclusively</h3>
          <ul class="rows">
            {sold.map((l) => (
              <li key={l.beatId} class="row">
                <span class="row-main">
                  <span class="row-title">{hub.beat(l.beatId)!.title}</span>
                  <span class="row-sub">to {l.soldTo}</span>
                </span>
                <span class="row-amount in">{formatMoney(l.revenue)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ListingDetail({ sim, beatId, onBack, run }: { sim: Simulation; beatId: number; onBack: () => void; run: Run }) {
  const hub = sim.beathub;
  const beat = hub.beat(beatId)!;
  const l = hub.listing(beatId) as Listing;
  const now = sim.state.clock.totalMinutes;
  const promoted = (l.promotedUntil ?? 0) > now;
  const listedDays = Math.floor((now - l.listedAt) / MINUTES_PER_DAY);
  const songs = sim.catalog.songs().filter((p) => p.beatId === beatId && p.status === 'out');
  usePhoneBack('your store', onBack);

  return (
    <div class="app">
      <section>
        <div class="detail-head">
          <Grade beat={beat} />
          <div>
            <p class="detail-title">{beat.title}</p>
            <Facts class="row-sub" items={[GENRES[beat.settings.genre].name, `${beat.settings.bpm} BPM`, keyLabel(beat.settings)]} />
          </div>
        </div>
        <div class="tiles">
          <Tile label="Earned" value={formatMoney(l.revenue).replace('.00', '')} />
          <Tile label="Sales" value={String(l.sales)} />
          <Tile label="Plays" value={compact(l.plays)} />
        </div>
        <p class="app-empty tiles-note">
          {l.status === 'listed'
            ? <Facts items={[`Listed ${listedDays === 0 ? 'today' : `${listedDays} day${listedDays === 1 ? '' : 's'} ago`}`, `${hub.interest(beatId)} buyer interest`]} />
            : 'Not listed'}
        </p>
      </section>

      <section>
        <h3 class="app-heading">Prices for this beat</h3>
        <ul class="rows">
          {LEASE_TIERS.map((t) => (
            <li key={t} class="row price-row">
              <span class="row-main">
                <span class="row-title">{LEASES[t].name}</span>
                <span class="row-sub">{LEASES[t].terms}</span>
              </span>
              <PriceStepper label={LEASES[t].name} value={hub.price(l, t)} steps={LEASES[t].steps} custom={l.prices[t] !== undefined}
                onChange={(price) => run(sim.dispatch('setBeatPrice', { beatId, tier: t, price }))} />
            </li>
          ))}
        </ul>
        <p class="app-empty">Better beats can charge more. Exclusive rights are sold through offers.</p>
        {Object.keys(l.prices).length > 0 && (
          <button class="link-button" onClick={() => run(sim.dispatch('resetBeatPrices', { beatId }))}>Use store-wide prices</button>
        )}
      </section>

      {l.status === 'listed' && (
        <section>
          <h3 class="app-heading">Promote</h3>
          <p class="app-empty">
            {promoted
              ? `Promoted for another ${until(l.promotedUntil!, now)}. Buying more adds days.`
              : 'BeatHub features your beat to more buyers: about three times the plays while it runs.'}
          </p>
          <div class="loan-amounts">
            {PROMOTIONS.map((p) => (
              <button key={p.days} class="order" onClick={() => run(sim.dispatch('promoteBeat', { beatId, days: p.days }))}>
                {p.days} days for {formatMoney(p.price).replace('.00', '')}
              </button>
            ))}
          </div>
        </section>
      )}

      {songs.length > 0 && (
        <section>
          <h3 class="app-heading">Songs with this beat</h3>
          <ul class="rows">
            {songs.map((p) => (
              <li key={p.id} class="row">
                <span class="row-main"><span class="row-title">{p.title}</span><span class="row-sub">{p.artist}</span></span>
                <span class="row-amount">{compact(p.streams)}</span>
              </li>
            ))}
          </ul>
          <p class="app-empty">A song people are playing brings more buyers to the beat behind it.</p>
        </section>
      )}

      {l.status === 'listed' && (
        <button class="link-button danger-link" onClick={() => { if (run(sim.dispatch('unlistBeat', { beatId }))) onBack(); }}>
          Unlist this beat
        </button>
      )}
    </div>
  );
}

// ---------- Offers ----------

function OffersTab({ sim, run }: { sim: Simulation; run: Run }) {
  useSimEvents(sim, ['offersChanged', 'catalogChanged', 'hour']);
  const offers = sim.state.beathub.offers;
  const limits = sim.catalog.overLimit();
  const open = offers.filter((o) => (o.status === 'open' || o.status === 'countered') && !limits.some((p) => p.id === o.placementId)).reverse();
  const past = offers.filter((o) => !(o.status === 'open' || o.status === 'countered')).slice(-8).reverse();
  const label: Record<string, string> = { accepted: 'Sold', declined: 'Declined', expired: 'Expired', passed: 'They passed', closed: 'Closed' };
  return (
    <div class="app">
      <p class="app-empty">Artists who love one of your better beats (score {EXCLUSIVES.minScore} and up) may offer to buy it outright. The beat then leaves your store.</p>
      {(open.length > 0 || limits.length > 0) && (
        <ul class="offers">{limits.map((p) => <li key={`limit${p.id}`}><LimitCard sim={sim} placement={p} run={run} /></li>)}{open.map((o) => <OfferCard key={o.id} sim={sim} offer={o} run={run} />)}</ul>
      )}
      {past.length > 0 && (
        <section>
          <h3 class="app-heading">Earlier offers</h3>
          <ul class="rows">
            {past.map((o) => (
              <li key={o.id} class="row">
                <span class="row-main">
                  <span class="row-title">{o.buyer}</span>
                  <Facts class="row-sub" items={[sim.beathub.beat(o.beatId)?.title, formatMoney(o.status === 'accepted' ? o.counter ?? sim.beathub.dealAmount(o, o.deal ?? 'balanced') : o.amount)]} />
                </span>
                <span class="row-time">{label[o.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// ---------- Trends ----------

function TrendsTab({ sim }: { sim: Simulation }) {
  useSimEvents(sim, ['trendsChanged', 'industryChanged', 'beatSold']);
  const view = sim.trends.view();
  const ranks = sim.industry.producerRanks();
  const you = ranks.find((r) => r.person === null)!;
  const shown = you.rank <= 6 ? ranks.slice(0, 6) : [...ranks.slice(0, 5), you];
  const crowd = (g: GenreId) => { const c = sim.industry.crowding(g); return c <= 0.96 ? 'Crowded' : c >= 1.04 ? 'Few rivals' : 'Some rivals'; };
  return (
    <div class="app">
      <p class="app-empty">What sells this week. Beats near the popular tempo get more plays and sales.</p>
      <ol class="trend-list">
        {view.map((t) => (
          <li key={t.genre} class="trend">
            <span class="trend-name">{GENRES[t.genre].name}</span>
            <span class={`trend-label ${t.label.toLowerCase()}`}><Icon name={t.direction} /> {t.label}</span>
            <Facts class="trend-bpm" items={[`Around ${t.hotBpm} BPM`, crowd(t.genre)]} />
          </li>
        ))}
      </ol>
      <section>
        <h3 class="app-heading">Top producers last week</h3>
        <ol class="rows">
          {shown.map((r) => (
            <li key={r.person?.id ?? 'you'} class={`row producer-rank ${r.person ? '' : 'you'}`}>
              <span class="producer-pos">{r.rank}</span>
              <span class="row-main"><span class="row-title">{r.person?.name ?? `${sim.state.player.alias} (you)`}</span></span>
              <span class="row-time">{r.sales} sale{r.sales === 1 ? '' : 's'}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

// ---------- Account ----------

function AccountTab({ sim, run }: { sim: Simulation; run: Run }) {
  const store = sim.state.beathub;
  const now = sim.state.clock.totalMinutes;
  const renews = store.proRenewsAt ? toCalendar(store.proRenewsAt) : null;
  return (
    <div class="app">
      <section class="plan-card">
        <p class="detail-title">{PLANS[store.plan].name} plan</p>
        {store.plan === 'free' ? (
          <>
            <p class="app-empty">BeatHub keeps 30% of each sale. List up to {PLANS.free.maxListings} beats.</p>
            <p class="app-empty">On Pro you keep it all and list as many as you like.</p>
            <button class="order" onClick={() => run(sim.dispatch('upgradePlan', {}))}>Go Pro for {formatMoney(PLANS.pro.price)} a month</button>
          </>
        ) : (
          <>
            <p class="app-empty">
              You keep 100% of sales; no listing limit. {store.proCancelled
                ? `Ends ${renews!.weekday} ${renews!.month} ${renews!.date} (in ${until(store.proRenewsAt!, now)}), then back to Free.`
                : `Renews ${renews!.weekday} ${renews!.month} ${renews!.date}, ${formatClock(renews!)} for ${formatMoney(PLANS.pro.price)}.`}
            </p>
            {store.proCancelled
              ? <button class="order" onClick={() => run(sim.dispatch('resumePro', {}))}>Keep Pro</button>
              : <button class="ghost-button" onClick={() => run(sim.dispatch('cancelPro', {}))}>Cancel Pro</button>}
          </>
        )}
      </section>

      <section>
        <h3 class="app-heading">Store-wide prices</h3>
        <ul class="rows">
          {LEASE_TIERS.map((t) => (
            <li key={t} class="row price-row">
              <span class="row-main">
                <span class="row-title">{LEASES[t].name}</span>
                <span class="row-sub">{LEASES[t].terms}</span>
              </span>
              <PriceStepper label={LEASES[t].name} value={store.defaultPrices[t]} steps={LEASES[t].steps}
                onChange={(price) => run(sim.dispatch('setDefaultPrice', { tier: t, price }))} />
            </li>
          ))}
        </ul>
        <p class="app-empty">Used by every listing unless you set a price on the beat itself. Buyers expect about {formatMoney(LEASES.mp3.reference)} for an MP3 lease of an average beat.</p>
      </section>
    </div>
  );
}

// ---------- App ----------

export function BeatHubApp({ sim, onError, onClose }: { sim: Simulation; onError: (message: string) => void; onClose: () => void }) {
  useSimEvents(sim, ['packsChanged', 'activityChanged', 'beathubChanged', 'beatSold', 'offersChanged', 'beatFinished', 'cashChanged', 'hour']);
  const [tab, setTab] = useState<Tab>('store');
  const [detail, setDetail] = useState<number | null>(null);
  const [packing, setPacking] = useState(false);
  const openOffers = sim.beathub.waiting();
  const run: Run = (r) => {
    if (!r.ok) onError(r.error);
    return r.ok;
  };

  if (detail !== null && sim.beathub.listing(detail)) {
    return <ListingDetail sim={sim} beatId={detail} onBack={() => setDetail(null)} run={run} />;
  }

  if (packing) return <PackMaker sim={sim} run={run} onBack={() => setPacking(false)} onStarted={onClose} />;

  const tabs: { id: Tab; name: string }[] = [
    { id: 'store', name: 'Store' },
    { id: 'packs', name: 'Packs' },
    { id: 'offers', name: openOffers ? `Offers (${openOffers})` : 'Offers' },
    { id: 'trends', name: 'Trends' },
    { id: 'account', name: 'Account' },
  ];
  return (
    <div class="app">
      <div class="tabs tabs-five" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} class="tab" onClick={() => setTab(t.id)}>{t.name}</button>
        ))}
      </div>
      {tab === 'store' && <StoreTab sim={sim} onOpen={setDetail} run={run} />}
      {tab === 'packs' && <PacksTab sim={sim} run={run} onNew={() => setPacking(true)} />}
      {tab === 'offers' && <OffersTab sim={sim} run={run} />}
      {tab === 'trends' && <TrendsTab sim={sim} />}
      {tab === 'account' && <AccountTab sim={sim} run={run} />}
    </div>
  );
}
