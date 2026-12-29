import { useEffect, useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import { limitOf, spread, weekOf, type Placement } from '../../../sim/catalog';
import { short } from '../../../sim/industry';
import { formatMoney } from '../../../sim/core/money';
import { toCalendar } from '../../../sim/core/time';
import { monthName } from '../../../sim/systems/CatalogSystem';
import { BRANDS } from '../../../content/brands';
import { LEASES } from '../../../content/beathub';
import { PLATFORM_IDS, SOCIETY, type PlatformId } from '../../../content/royalties';
import { useSimEvents } from '../../hooks/useSim';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { usePhoneBack } from '../back';
import { LimitCard, percent, type Run } from '../beathub/OfferCard';
import { Cover, useDetailScroll } from '../industry/bits';
import { PersonPage } from '../industry/PersonPage';
import { CreditCard } from './CreditCard';
import { dayLabel, Tile } from './parts';
import { ReleasePage, ReleasesTab } from './Releases';

const PLATFORM_NAMES: Record<PlatformId, string> = {
  streamly: BRANDS.streaming, pearMusic: BRANDS.pearMusic, video: BRANDS.video, cloudSound: BRANDS.cloudSound,
};
const licenseName = (p: Placement) => (p.tier === 'exclusive' ? 'Exclusive' : p.tier === 'collab' ? 'Your session' : LEASES[p.tier].name);
/** Out without your name on it. */
const unnamed = (p: Placement) => p.credit === 'missing' && p.status === 'out';
const cents = (raw: number) => formatMoney(Math.floor(raw));

function SongCover({ p, size }: { p: Placement; size?: number }) {
  return <Cover song={{ id: p.songId!, artistId: p.artistId }} size={size} />;
}

function JoinCard({ sim, run }: { sim: Simulation; run: Run }) {
  const { missed } = sim.state.catalog;
  return (
    <section class="plan-card">
      <h3 class="app-heading">Join to get paid</h3>
      <p class="app-empty">Every play of a song you produced earns you a little. {BRANDS.royalties} collects it for you. Plays from before you join don't pay.</p>
      {missed >= 1 && <p class="bee-missed">Missed so far: {cents(missed)}</p>}
      <button class="order" onClick={() => run(sim.dispatch('joinSociety', {}))}>Join for {formatMoney(SOCIETY.joinFee).replace('.00', '')}</button>
    </section>
  );
}

function SongPage({ sim, p, run, onBack, onArtist }: { sim: Simulation; p: Placement; run: Run; onBack: () => void; onArtist: () => void }) {
  const top = useDetailScroll();
  usePhoneBack(BRANDS.royalties, onBack);
  const beat = sim.beathub.beat(p.beatId);
  const limit = limitOf(p);
  const { plays } = spread(p.mix, p.counted);
  const rank = sim.industry.rankOf(p.songId!);
  const missing = unnamed(p);
  const featId = sim.industry.song(p.songId!)?.featId ?? null;
  const feat = featId === null ? undefined : sim.industry.person(featId);
  return (
    <div class="app" ref={top}>
      <section class="ind-hero">
        <SongCover p={p} size={64} />
        <div class="ind-hero-text">
          <h3 class="ind-name">{p.title}</h3>
          <p class="ind-meta">{sim.industry.person(p.artistId) ? <button class="link-button" onClick={onArtist}>{p.artist}</button> : p.artist}{feat && ` with ${feat.name}`}</p>
          <Facts class="ind-meta" items={[`Your beat "${beat?.title ?? 'Unknown'}"`, `Out ${dayLabel(p.day)}`]} />
        </div>
      </section>
      {p.status === 'down' && <p class="ind-note feud">Taken down. It no longer gets streams.</p>}
      {rank && <p class="ind-note">Number {rank} on this week's Top 50.</p>}
      <LimitCard sim={sim} placement={p} run={run} />
      {missing && <CreditCard sim={sim} p={p} run={run} onArtist={onArtist} />}
      <div class="tiles" role="group" aria-label="Song totals">
        <Tile label={missing ? 'On hold' : 'Royalties'} value={cents(missing ? p.held : p.earned)} />
        <Tile label="Streams" value={short(p.streams)} />
        <Tile label="Last 7 days" value={short(weekOf(p))} />
      </div>
      <section>
        <h3 class="app-heading">Your deal</h3>
        <ul class="rows">
          <li class="row">
            <span class="row-main"><span class="row-title">{licenseName(p)}</span>
              <span class="row-sub">{limit === null ? 'No stream limit' : `${p.streams.toLocaleString('en-US')} of ${limit.toLocaleString('en-US')} streams used`}</span>
              {limit !== null && <span class="skill-track" role="meter" aria-label="Streams used" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(limit, p.streams)}>
                <span class={p.overLimit ? 'is-over' : ''} style={{ width: `${Math.min(100, (p.streams / limit) * 100)}%` }} />
              </span>}
            </span>
          </li>
          <li class="row">
            <span class="row-main"><span class="row-title">Your royalty</span><span class="row-sub">Share of everything the song earns</span></span>
            <span class="row-amount">{percent(p.royalty)}</span>
          </li>
        </ul>
      </section>
      <section>
        <h3 class="app-heading">Where it's played</h3>
        <ul class="rows">
          {PLATFORM_IDS.map((id) => (
            <li key={id} class="row"><span class="row-main"><span class="row-title">{PLATFORM_NAMES[id]}</span></span><span class="row-amount">{short(plays[id])}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function SongsTab({ sim, fresh, onOpen, run }: { sim: Simulation; fresh: number; onOpen: (id: number) => void; run: Run }) {
  const { catalog } = sim;
  const songs = catalog.songs();
  const planned = catalog.planned().length;
  const next = catalog.upcoming()[0];
  return (
    <>
      {sim.state.catalog.joinedAt === null ? <JoinCard sim={sim} run={run} /> : (
        <div class="tiles" role="group" aria-label="Your catalog">
          <Tile label="Next payout" value={next ? formatMoney(next.amount) : '$0'} />
          <Tile label="Streams" value={short(sim.state.catalog.totalStreams)} />
          <Tile label="Songs" value={String(songs.length)} />
        </div>
      )}
      <section>
        <h3 class="app-heading">Songs on your beats</h3>
        {planned > 0 && <p class="ind-caption">{planned === 1 ? '1 artist is' : `${planned} artists are`} working on a song. New music drops on Fridays.</p>}
        {songs.length === 0 && planned === 0 && <p class="app-empty">Nothing yet. Some artists who buy a beat on {BRANDS.beatStore} go on to release a song with it.</p>}
        <ul class="ind-list">
          {songs.map((p, i) => {
            const rank = sim.industry.rankOf(p.songId!);
            return (
              <li key={p.id}>
                <button class="ind-row" onClick={() => onOpen(p.id)}>
                  <SongCover p={p} />
                  <span class="ind-main">
                    <span class="ind-title">{p.title}</span>
                    <span class="ind-sub">{p.artist}</span>
                    {p.overLimit ? <span class="ind-sub bee-alert">Needs your answer</span>
                      : unnamed(p) ? <span class="ind-sub bee-alert">{p.claimAt === null ? 'Your name is missing' : 'Claim being checked'}</span>
                      : p.status === 'down' ? <span class="ind-sub">Taken down</span>
                      : i < fresh ? <span class="ind-sub bee-new">New</span> : null}
                  </span>
                  <span class="ind-end"><span>{short(p.streams)}</span>{rank && <span class="ind-rank-tag">#{rank}</span>}</span>
                  <Icon name="right" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

function PayoutsTab({ sim, run }: { sim: Simulation; run: Run }) {
  const { catalog } = sim.state;
  const upcoming = sim.catalog.upcoming();
  if (catalog.joinedAt === null) return <JoinCard sim={sim} run={run} />;
  return (
    <>
      <section>
        <h3 class="app-heading">On the way</h3>
        <p class="ind-caption">Paid on the 1st, one to two months after the plays.</p>
        {upcoming.length === 0 ? <p class="app-empty">Nothing yet. Royalties add up here every day a song is played.</p> : (
          <ul class="rows">
            {upcoming.map((u) => (
              <li key={u.month} class="row">
                <span class="row-main"><span class="row-title">{monthName(u.month)} plays</span><span class="row-sub">Paid on {dayLabel(u.payDay)}</span></span>
                <span class="row-amount">{formatMoney(u.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 class="app-heading">Paid <span class="count">{formatMoney(catalog.paidTotal)}</span></h3>
        {catalog.statements.length === 0 ? <p class="app-empty">No payouts yet.</p> : (
          <ul class="rows">
            {[...catalog.statements].reverse().map((s) => (
              <li key={s.month} class="row">
                <span class="row-main"><span class="row-title">{monthName(s.month)} plays</span><span class="row-sub">{dayLabel(toCalendar(s.paidAt).day)}</span></span>
                <span class="row-amount in">{formatMoney(s.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** BeeMI: songs on your beats, what they earn, when you get paid, and the releases you plan yourself. */
export function BeeMiApp({ sim, onError }: { sim: Simulation; onError: (message: string) => void }) {
  useSimEvents(sim, ['catalogChanged', 'industryChanged', 'offersChanged', 'relationsChanged', 'sessionsChanged', 'hour']);
  const [tab, setTab] = useState<'songs' | 'releases' | 'payouts'>('songs');
  const [songId, setSongId] = useState<number | null>(null);
  const [releaseId, setReleaseId] = useState<number | null>(null);
  const [person, setPerson] = useState<number | null>(null);
  const [fresh] = useState(sim.state.catalog.unseen);
  useEffect(() => void sim.dispatch('seeSongs', {}), []);
  const run: Run = (r) => {
    if (!r.ok) onError(r.error);
    return r.ok;
  };
  const open = songId === null ? undefined : sim.catalog.placement(songId);
  if (person !== null) return <PersonPage key={person} sim={sim} personId={person} backTo={BRANDS.royalties} onBack={() => setPerson(null)} onOpen={setPerson} />;
  if (open) return <SongPage key={open.id} sim={sim} p={open} run={run} onBack={() => setSongId(null)} onArtist={() => setPerson(open.artistId)} />;
  const release = releaseId === null ? undefined : sim.releases.collab(releaseId);
  if (release?.status === 'ready') return <ReleasePage key={release.id} sim={sim} c={release} run={run} onBack={() => setReleaseId(null)} onArtist={() => setPerson(release.artistId)} />;
  const ready = sim.releases.ready().length;
  return (
    <div class="app">
      <div class="tabs" role="tablist">
        {([['songs', 'Songs'], ['releases', ready ? `Releases (${ready})` : 'Releases'], ['payouts', 'Payouts']] as const).map(([id, name]) => (
          <button key={id} role="tab" aria-selected={tab === id} class="tab" onClick={() => setTab(id)}>{name}</button>
        ))}
      </div>
      {tab === 'songs' && <SongsTab sim={sim} fresh={fresh} onOpen={setSongId} run={run} />}
      {tab === 'releases' && <ReleasesTab sim={sim} run={run} onOpen={setReleaseId} />}
      {tab === 'payouts' && <PayoutsTab sim={sim} run={run} />}
    </div>
  );
}
