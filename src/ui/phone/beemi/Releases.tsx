import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import type { Collab } from '../../../sim/relations';
import { short } from '../../../sim/industry';
import { formatMoney, type Cents } from '../../../sim/core/money';
import { toCalendar } from '../../../sim/core/time';
import { BRANDS } from '../../../content/brands';
import { labelOf } from '../../../sim/industry';
import { gradeFor } from '../../../content/quality';
import { DISTRO } from '../../../content/sessions';
import { Icon } from '../../components/Icon';
import { usePhoneBack } from '../back';
import { percent, type Run } from '../beathub/OfferCard';
import { Face, useDetailScroll } from '../industry/bits';
import { dayLabel, Tile } from './parts';

const money = (c: Cents) => formatMoney(c).replace('.00', '');
const todayOf = (sim: Simulation) => toCalendar(sim.state.clock.totalMinutes).day;
const inDays = (n: number) => (n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days`);

/** A burned disc: the song has no cover until it comes out. */
export function Demo({ id, size = 40 }: { id: number; size?: number }) {
  return (
    <svg class="ind-cover" width={size} height={size} viewBox="0 0 10 10" shape-rendering="crispEdges" aria-hidden="true">
      <rect width="10" height="10" fill="#3a3c44" />
      <path d="M3 1h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#c4c2b8" />
      <path d="M3 3h4v4h-4z" fill={`hsl(${(id * 47) % 360} 45% 48%)`} />
      <path d="M4 4h2v2h-2z" fill="#16181d" />
    </svg>
  );
}

export function SongGrade({ quality }: { quality: number }) {
  const { grade, label } = gradeFor(quality);
  return <span class={`grade grade-${grade} mini`} title={label} aria-label={`Song grade ${grade}, ${label}`}>{grade}</span>;
}

function JoinDistro({ sim, run }: { sim: Simulation; run: Run }) {
  return <button class="order" onClick={() => run(sim.dispatch('joinDistro', {}))}>Get it for {formatMoney(DISTRO.yearly)} a year</button>;
}

/** Only shown while you aren't a member: distribution alone doesn't collect royalties. */
function RoyaltyNote({ sim }: { sim: Simulation }) {
  if (sim.state.catalog.joinedAt !== null) return null;
  return <p class="app-empty">Royalties are separate. Join {BRANDS.royalties} under Songs before release day, or the plays won't pay you.</p>;
}

/** Songs from your sessions that aren't out yet. */
export function ReleasesTab({ sim, run, onOpen }: { sim: Simulation; run: Run; onOpen: (id: number) => void }) {
  const today = todayOf(sim);
  const active = sim.releases.active();
  const waiting = sim.releases.waiting();
  const ready = waiting.filter((c) => c.status === 'ready' && c.label === null);
  const planned = waiting.filter((c) => c.status === 'scheduled').sort((a, b) => a.day! - b.day!);
  const until = sim.state.relations.distroUntil;
  const renews = until === null ? null : toCalendar(until);
  // Songs you can release come first; the offer follows them.
  const plan = !active && (
    <section class="plan-card">
      <h3 class="app-heading">Put your own songs out</h3>
      <p class="app-empty">Distribution sends the songs you make in sessions to {BRANDS.streaming} and every other platform. One price for as many songs as you like.</p>
      <RoyaltyNote sim={sim} />
      <JoinDistro sim={sim} run={run} />
    </section>
  );
  return (
    <>
      {ready.length === 0 && plan}
      <section>
        <h3 class="app-heading">Ready to release</h3>
        {ready.length === 0 ? (
          <p class="app-empty">{planned.length > 0 ? 'Nothing right now.' : `Nothing yet. Make a song with an artist first: ask one for a session in your ${BRANDS.social} DMs.`}</p>
        ) : (
          <ul class="ind-list">
            {ready.map((c) => (
              <li key={c.id}>
                <button class="ind-row" onClick={() => onOpen(c.id)}>
                  <Demo id={c.id} />
                  <span class="ind-main">
                    <span class="ind-title">{c.title}</span>
                    <span class="ind-sub">{c.artist}</span>
                    {today - c.madeDay >= DISTRO.impatientDays && <span class="ind-sub bee-alert">They're tired of waiting</span>}
                  </span>
                  <SongGrade quality={c.quality} />
                  <Icon name="right" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {planned.length > 0 && (
        <section>
          <h3 class="app-heading">Coming out</h3>
          <ul class="ind-list">
            {planned.map((c) => (
              <li key={c.id} class="ind-row">
                <Demo id={c.id} />
                <span class="ind-main">
                  <span class="ind-title">{c.title}</span>
                  <span class="ind-sub">{credits(sim, c)}</span>
                  {c.label && <span class="ind-sub">Released by {labelOf(sim.state.industry, c.label)?.name ?? 'their label'}</span>}
                </span>
                <span class="ind-end"><span class="rel-date">{dayLabel(c.day!)}</span><span class="rel-left">{inDays(c.day! - today)}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {ready.length > 0 && plan}
      {renews && (
        <section>
          <p class="app-empty">Distribution renews on {renews.month} {renews.date}, {renews.year} for {formatMoney(DISTRO.yearly)}.</p>
          {waiting.length > 0 && <RoyaltyNote sim={sim} />}
        </section>
      )}
    </>
  );
}

function credits(sim: Simulation, c: Collab): string {
  const feat = c.featId === null ? undefined : sim.industry.person(c.featId);
  return feat ? `${c.artist} with ${feat.name}` : c.artist;
}

/** Plan a release: the Friday, the promo and who else is on it. */
export function ReleasePage({ sim, c, run, onBack, onArtist }: { sim: Simulation; c: Collab; run: Run; onBack: () => void; onArtist: () => void }) {
  const top = useDetailScroll();
  usePhoneBack('your releases', onBack);
  const { releases } = sim;
  const today = todayOf(sim);
  const fridays = releases.fridays();
  const friends = releases.features(c);
  const early = (day: number) => day - today >= DISTRO.pitchDays;
  const [picked, setDay] = useState<number | null>(null);
  const [promo, setPromo] = useState(0);
  const [guest, setFeat] = useState<number | null>(null);
  // Days pass while the page is open: fall back when a choice is gone.
  const day = picked !== null && fridays.includes(picked) ? picked : fridays.find(early) ?? fridays[0]!;
  const featId = friends.some((f) => f.id === guest) ? guest : null;
  const { price } = DISTRO.promos[promo]!;
  const [low, high] = releases.forecast(c, { day, promo, featId });
  const share = featId === null ? c.share : c.share * (1 - DISTRO.featShare);
  const schedule = () => {
    if (run(sim.dispatch('scheduleRelease', { collabId: c.id, day, promo, featId }))) onBack();
  };
  return (
    <div class="app" ref={top}>
      <section class="ind-hero">
        <Demo id={c.id} size={60} />
        <div class="ind-hero-text">
          <h3 class="ind-name">{c.title}</h3>
          <p class="ind-meta"><button class="link-button" onClick={onArtist}>{c.artist}</button></p>
          <p class="ind-meta">Produced by {sim.state.player.alias}</p>
        </div>
        <SongGrade quality={c.quality} />
      </section>

      <section>
        <h3 class="app-heading">Which Friday?</h3>
        <div class="rel-dates" role="radiogroup" aria-label="Release date">
          {fridays.map((f) => (
            <button key={f} role="radio" aria-checked={f === day} class="deal-option rel-day" onClick={() => setDay(f)}>
              <span class="deal-cash">{dayLabel(f)}</span>
              <span class="deal-share">{inDays(f - today)}</span>
            </button>
          ))}
        </div>
        <p class="app-empty">{early(day)
          ? 'Early enough to pitch it to playlists.'
          : `Too soon for playlists. They need ${DISTRO.pitchDays} days, so pick ${dayLabel(fridays.find(early)!)} or later.`}</p>
      </section>

      <section>
        <h3 class="app-heading">Promo</h3>
        <div class="rel-promos" role="radiogroup" aria-label="Promo">
          {DISTRO.promos.map((o, i) => (
            <button key={o.name} role="radio" aria-checked={i === promo} class="deal-option" onClick={() => setPromo(i)}>
              <span class="deal-cash">{o.price ? money(o.price) : 'Free'}</span>
              <span class="deal-name">{o.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 class="app-heading">Add a feature</h3>
        {friends.length === 0 ? <p class="app-empty">Other artists who are your friends would jump on this song.</p> : (
          <>
            <p class="app-empty">They bring their fans and take {percent(DISTRO.featShare)} of the song, off the top.</p>
            <div class="rel-guests" role="radiogroup" aria-label="Feature">
              <button role="radio" aria-checked={featId === null} class="rel-guest" onClick={() => setFeat(null)}>Just {c.artist}</button>
              {friends.map((f) => (
                <button key={f.id} role="radio" aria-checked={featId === f.id} class="rel-guest" onClick={() => setFeat(f.id)}>
                  <Face person={f} size={28} />
                  <span class="rel-guest-name">{f.name}</span>
                  <span class="rel-listeners">{short(sim.industry.listeners(f))} listeners</span>
                </button>
              ))}
            </div>
          </>
        )}
      </section>

      <section>
        <div class="tiles rel-sum" role="group" aria-label="Your plan">
          <Tile label="Plays in the first week" value={`${short(low)} to ${short(high)}`} />
          <Tile label="Your share" value={percent(share)} />
        </div>
        {releases.active() ? (
          <button class="order rel-go" onClick={schedule}>Release on {dayLabel(day)}{price > 0 && ` for ${money(price)}`}</button>
        ) : (
          <>
            <p class="app-empty">You need distribution to release this.</p>
            <div class="rel-go"><JoinDistro sim={sim} run={run} /></div>
          </>
        )}
        <RoyaltyNote sim={sim} />
      </section>
    </div>
  );
}
