import { useState } from 'preact/hooks';
import { CLUB_IDS, CLUBS, FESTIVAL, nightWord, RIG, RIG_SLOTS, type ClubId, type RigSlot } from '../../../content/empire';
import type { Show } from '../../../sim/empire';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { PhoneInput } from '../../components/PhoneInput';
import { usePhoneBack } from '../back';
import { dayLabel, Tile } from '../beemi/parts';
import { signedMoney } from '../format';
import { useDetailScroll } from '../industry/bits';
import { count, Level, money, type TabProps } from '../roomboss/parts';
import { todayOf } from '../signhere/parts';
import { Confirm, dateOf, empire, Problem, RunBy, type PageProps, type TabBody } from './parts';

const n = (v: number) => v.toLocaleString('en-US');

/** The three clubs, with what they cost and why you can't have one yet. */
function Sites({ sim, run }: TabProps) {
  const { club } = sim;
  const c = empire(sim).club;
  const away = sim.city.district() !== 'strip';
  const take = (site: ClubId, how: 'rent' | 'buy') => run(sim.dispatch('takeClub', { site, how }));
  return (
    <>
      {away && <p class="app-empty sh-block">Go to The Strip to sign for one of them.</p>}
      <ul class="rows">
        {CLUB_IDS.map((id) => {
          const s = CLUBS[id];
          const mine = c.lease?.site === id;
          const own = mine && c.lease!.tenure === 'own';
          const why = away || own ? null : club.takeBlocker(id, mine ? 'buy' : 'rent');
          const left = c.lease && !mine ? ` You get ${money(club.payout())} for ${CLUBS[c.lease.site].name}, and your sound, lights and bar come along.` : '';
          return (
            <li key={id} class="tf-job">
              <div class="rb-gear-head"><span class="row-title">{s.name}</span><span class="row-sub">{n(s.capacity)} people</span></div>
              <p class="row-sub">{s.blurb}</p>
              <Facts class="row-sub" items={[`${money(s.weekend)} a week to run`, mine && (own ? 'You own it' : 'You rent it')]} />
              {!own && (
                <div class="tf-answers">
                  {!mine && <Confirm quiet label={`Rent, ${money(s.rent)} a week`} disabled={away || !!club.takeBlocker(id, 'rent')} text={`${money(club.price(id, 'rent'))} deposit now, then ${money(s.rent)} every Monday.${left}`} yes="Rent it" no="Not now" onYes={() => take(id, 'rent')} />}
                  <Confirm quiet label={`Buy, ${money(s.price)}`} disabled={away || !!club.takeBlocker(id, 'buy')} text={`${money(s.price)} from the group's account, and no more rent.${left}`} yes="Buy it" no="Not now" onYes={() => take(id, 'buy')} />
                </div>
              )}
              <Problem text={why} />
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function SitesPage({ sim, run, backTo, onBack }: PageProps) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const c = empire(sim).club;
  const blocked = sim.club.leaveBlocker();
  return (
    <div class="app" ref={top}>
      <section><p class="detail-title">Clubs on The Strip</p><Sites sim={sim} run={run} /></section>
      {c.lease && (
        <section>
          <Confirm label={c.lease.tenure === 'own' ? 'Sell your club' : 'Give up your club'} disabled={!!blocked} text={`The group gets ${money(sim.club.payout())}. Your sound, lights and bar go into storage for your next place.`} yes={c.lease.tenure === 'own' ? 'Sell it' : 'Give it up'} onYes={() => { if (run(sim.dispatch('leaveClub', {}))) onBack(); }} />
          <Problem text={blocked} />
        </section>
      )}
    </div>
  );
}

/** Your club: what's coming up, how it does, and what's in it. */
export function ClubTab({ sim, run, go }: TabBody) {
  const { club } = sim;
  const c = empire(sim).club;
  const site = club.site();
  const today = todayOf(sim);
  const [name, setName] = useState<string | null>(null);
  if (!site) {
    return (
      <section>
        <p class="detail-title">Your own club</p>
        <p class="app-empty">Plan shows, sell tickets and keep the bar. You can have one at a time and move up later.</p>
        <Sites sim={sim} run={run} />
      </section>
    );
  }
  const lease = c.lease!;
  const festival = club.festivalBlocker();
  const show = (s: Show) => (
    <li key={s.id} class="tf-job">
      <div class="rb-gear-head"><span class="row-title">{s.festival ? FESTIVAL.name : s.acts[0]!.name}</span><span class="row-amount">{s.day === today ? 'Today' : dateOf(s.day)}</span></div>
      {(s.festival || s.acts.length > 1) && <p class="row-sub">{s.festival ? s.acts.map((a) => a.name).join(', ') : `With ${s.acts.slice(1).map((a) => a.name).join(' and ')}`}</p>}
      <Facts class="row-sub" items={[`${n(s.sold)} of ${n(club.capacity(s))} tickets sold`, `${money(s.ticket)} each`]} />
      {s.day > today && <div class="tf-end"><Confirm label="Cancel" text="The artists keep half of their fee, and promo is gone. People will talk." yes="Cancel the show" no="Keep it" onYes={() => run(sim.dispatch('cancelShow', { showId: s.id }))} /></div>}
      {s.day === today && <p class="row-sub sh-new">{s.festival ? 'Be at the old pier' : 'Be at your club'} from 20:00 to run the night yourself.</p>}
    </li>
  );
  const upcoming = club.upcoming();
  return (
    <>
      <section>
        {name === null ? (
          <div class="rb-name"><p class="detail-title">{c.name}</p><button class="link-button" onClick={() => setName(c.name)}>Rename</button></div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); if (run(sim.dispatch('renameClub', { name }))) setName(null); }}>
            <PhoneInput label="Club name" value={name} maxLength={24} onChange={setName}><button type="submit" class="order quiet" disabled={!name.trim()}>Save</button></PhoneInput>
          </form>
        )}
        <Facts class="row-sub" items={[site.name, `${n(site.capacity)} people`, lease.tenure === 'own' ? 'You own it' : `${money(site.rent)} rent a week`]} />
        {lease.missed > 0 && <p class="rb-alert tf-gap">{count(lease.missed, 'week')} behind on the rent. After three the club is gone.</p>}
        <div class="tiles sh-tiles tf-two" role="group" aria-label="Your club">
          <Tile label="A normal weekend" value={signedMoney(Math.round(club.weekend() / 1000) * 1000).replace('.00', '')} />
          <Tile label="Sold out shows" value={String(c.soldOut)} />
        </div>
      </section>
      <RunBy sim={sim} role="club" go={go} />
      <section>
        <h3 class="app-heading">Coming up</h3>
        {upcoming.length === 0 ? <p class="app-empty">No shows planned. On normal nights only the bar makes money.</p> : <ul class="rows">{upcoming.map(show)}</ul>}
        <button class="order sh-go" onClick={() => go({ page: 'show', festival: false })}>Plan a show</button>
      </section>
      <section>
        <h3 class="app-heading">{FESTIVAL.name}</h3>
        <p class="app-empty">{festival ?? `The city trusts you with the old pier. ${FESTIVAL.acts} artists, one long night and up to ${n(FESTIVAL.stages.at(-1)!.capacity)} people.`}</p>
        {!festival && <div class="tf-end"><button class="order quiet" onClick={() => go({ page: 'show', festival: true })}>Plan the festival</button></div>}
      </section>
      <section>
        <div class="rb-sound"><h3 class="app-heading">Buzz</h3><span class="tf-word">{c.buzz >= 65 ? 'The place to be' : c.buzz >= 40 ? 'People talk about it' : c.buzz >= 18 ? 'Some know it' : 'Nobody talks about it'}</span></div>
        <Level label="How much people talk about your club" value={c.buzz} />
        <div class="rb-sound tf-gap"><h3 class="app-heading">Atmosphere</h3><span class="tf-word">{club.vibe()}</span></div>
        <Level label="How good a night here feels" value={club.vibe()} />
        <p class="app-empty">Both bring more people and bigger artists. Good shows make buzz, and upgrades make atmosphere.</p>
      </section>
      <section>
        <h3 class="app-heading">Upgrades</h3>
        <ul class="rows">{RIG_SLOTS.map((slot) => <Rig key={slot} sim={sim} run={run} slot={slot} />)}</ul>
      </section>
      {c.reports.length > 0 && (
        <section>
          <h3 class="app-heading">Last nights</h3>
          <ul class="rows">
            {[...c.reports].reverse().slice(0, 10).map((r) => (
              <li key={r.id} class="row">
                <span class="row-main">
                  <span class="row-title">{r.festival ? FESTIVAL.name : r.name}</span>
                  <Facts class="row-sub" items={[dayLabel(r.day), nightWord(r.night)]} />
                  <span class="row-sub">{n(r.guests)} of {n(r.capacity)} people</span>
                </span>
                <span class={`row-amount ${r.profit < 0 ? 'sh-bad' : 'in'}`}>{signedMoney(r.profit)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <button class="row row-button" onClick={() => go({ page: 'sites' })}>
          <span class="row-main"><span class="row-title">Move or leave</span><span class="row-sub">See all three clubs on The Strip.</span></span><Icon name="right" />
        </button>
      </section>
    </>
  );
}

function Rig({ sim, run, slot }: TabProps & { slot: RigSlot }) {
  const { name, blurb, levels } = RIG[slot];
  const at = empire(sim).club.rig[slot];
  const next = levels[at + 1];
  return (
    <li class="rb-gear">
      <div class="rb-gear-head">
        <span class="row-title">{name}</span>
        <span class="rb-pips" aria-label={`Level ${at} of ${levels.length - 1}`}>{levels.slice(1).map((l, i) => <span key={l.name} class={i < at ? 'rb-pip-on' : ''} />)}</span>
      </div>
      <p class="row-sub">{levels[at]!.name}. {blurb}</p>
      {next ? (
        <div class="rb-line">
          <span class="row-main"><span class="rb-next">{next.name}</span><span class="row-sub">+{next.vibe - levels[at]!.vibe} atmosphere</span></span>
          <button class="order quiet" disabled={empire(sim).cash < next.price} onClick={() => run(sim.dispatch('buyRig', { slot }))}>{money(next.price)}</button>
        </div>
      ) : <p class="row-sub rb-good">The best there is.</p>}
    </li>
  );
}
