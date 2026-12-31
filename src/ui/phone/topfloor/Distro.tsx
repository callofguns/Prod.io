import { useState } from 'preact/hooks';
import { BRANDS } from '../../../content/brands';
import { ADVANCE_NAMES, CLIENTS, COMPANIES, DISTRO_CUTS, type AdvanceId } from '../../../content/empire';
import { LABEL } from '../../../content/label';
import { GENRES } from '../../../content/music';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { usePhoneBack } from '../back';
import { Tile } from '../beemi/parts';
import { useDetailScroll } from '../industry/bits';
import { count, money } from '../roomboss/parts';
import { percent, timeLeft, todayOf } from '../signhere/parts';
import { Choices, Confirm, empire, guess, guessClass, Problem, RunBy, StartCompany, whole, type PageProps, type TabBody } from './parts';

const KIND = { label: 'Small label', artist: 'Artist' } as const;
const WANTS: Record<AdvanceId, string> = { none: "Doesn't need an advance", small: 'Hopes for a small advance', big: 'Hopes for a big advance' };
const mood = (m: number) => (m >= 62 ? 'Happy' : m >= CLIENTS.stay ? 'Okay' : 'Wants to leave');
const moodClass = (m: number) => (m >= 62 ? 'sh-good' : m >= CLIENTS.stay ? '' : 'sh-bad');
const trend = (g: number) => {
  const p = Math.round(g * 100);
  return p === 0 ? 'Steady' : p > 0 ? `Up ${p}% a month` : `Down ${-p}% a month`;
};

/** Who wants in, who is in, and the platform that carries them. */
export function DistroTab({ sim, run, go }: TabBody) {
  const { distro } = sim;
  const s = empire(sim);
  const today = todayOf(sim);
  if (!distro.active()) {
    return (
      <StartCompany sim={sim} run={run} company="distro">
        <p class="detail-title">Distribution</p>
        <p class="app-empty">{COMPANIES.distro.what} They come to you, and you choose who gets in and on what terms.</p>
        {sim.label.active() && <p class="app-empty">Your own label also stops paying {BRANDS.royalties}'s {percent(LABEL.distribution)}.</p>}
      </StartCompany>
    );
  }
  const waiting = s.applications.filter((a) => !a.refused);
  const next = distro.nextPipes();
  const pipes = distro.pipes();
  return (
    <>
      <section>
        <div class="tiles sh-tiles tf-two" role="group" aria-label="Distribution at a glance">
          <Tile label="Your cut, each month" value={whole(distro.expected())} />
          <Tile label="Clients" value={`${s.clients.length} of ${pipes.clients}`} />
        </div>
        <p class="app-empty">Your cut comes in on the 1st, together with advances they pay back.</p>
      </section>
      <RunBy sim={sim} role="distro" go={go} />
      <section>
        <h3 class="app-heading">Want to join</h3>
        {waiting.length === 0 ? <p class="app-empty">Nobody right now. More clients make you better known, and then more people ask.</p> : (
          <ul class="ind-list">
            {waiting.map((a) => (
              <li key={a.id}>
                <button class="ind-row" onClick={() => go({ page: 'application', id: a.id })}>
                  <span class="ind-main">
                    <span class="ind-title">{a.name}</span>
                    <Facts class="ind-sub" items={[KIND[a.kind], GENRES[a.genre].name]} />
                    <span class="ind-sub">{WANTS[a.wants]}</span>
                  </span>
                  <span class="ind-end"><span>{money(a.monthly - (a.monthly % 100))}</span><span class="sh-small">a month</span></span>
                  <Icon name="right" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 class="app-heading">Clients</h3>
        {s.clients.length === 0 ? <p class="app-empty">None yet.</p> : (
          <ul class="ind-list">
            {[...s.clients].sort((a, b) => b.monthly * b.cut - a.monthly * a.cut).map((c) => (
              <li key={c.id}>
                <button class="ind-row" onClick={() => go({ page: 'client', id: c.id })}>
                  <span class="ind-main">
                    <span class="ind-title">{c.name}</span>
                    <Facts class="ind-sub" items={[<span class={moodClass(c.mood)}>{mood(c.mood)}</span>, timeLeft(c.endsDay - today)]} />
                    {c.owed > 0 && <span class="ind-sub">Owes you {whole(c.owed)}</span>}
                  </span>
                  <span class="ind-end"><span>{whole(c.monthly * c.cut)}</span><span class="sh-small">your {percent(c.cut)}</span></span>
                  <Icon name="right" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 class="app-heading">Platform</h3>
        <p class="row-title">{pipes.name}</p>
        <Facts class="row-sub" items={[`Room for ${pipes.clients}`, `${money(pipes.weekly)} a week`]} />
        {next && (
          <div class="rb-line">
            <span class="row-main"><span class="rb-next">{next.name}</span><Facts class="row-sub" items={[`Room for ${next.clients}`, 'Happier clients', `${money(next.weekly)} a week`]} /></span>
            <button class="order quiet" disabled={s.cash < next.price} onClick={() => run(sim.dispatch('upgradePipes', {}))}>{money(next.price)}</button>
          </div>
        )}
      </section>
    </>
  );
}

/** Someone wants to join: their numbers, and your one offer. */
export function ApplicationPage({ sim, run, id, backTo, onBack }: PageProps & { id: number }) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const { distro } = sim;
  const [cut, setCut] = useState<number>(0.15);
  const [advance, setAdvance] = useState<AdvanceId>('none');
  const a = empire(sim).applications.find((x) => x.id === id);
  if (!a) return <div class="app" ref={top}><p class="app-empty">They found somebody else.</p></div>;
  const interest = distro.interest(a, cut, advance);
  const cost = distro.advanceFor(a, advance);
  const months = distro.payback(a, advance);
  const blocked = distro.offerBlocker(a, advance);
  const days = a.untilDay - todayOf(sim);
  return (
    <div class="app" ref={top}>
      <section>
        <p class="detail-title">{a.name}</p>
        <Facts class="row-sub" items={[KIND[a.kind], GENRES[a.genre].name, days <= 0 ? 'Decides today' : `Waits ${count(days, 'more day')}`]} />
        <div class="tiles sh-tiles tf-two" role="group" aria-label="Their numbers">
          <Tile label="Makes a month" value={money(a.monthly - (a.monthly % 100))} />
          <Tile label="They say" value={trend(a.growth).replace(' a month', '')} />
        </div>
        <p class="app-empty">{WANTS[a.wants]}.</p>
      </section>
      <section>
        <h3 class="app-heading">Your cut</h3>
        <Choices label="Your cut" class="tf-cuts" value={cut} onPick={setCut} options={DISTRO_CUTS.map((c) => ({ id: c as number, name: percent(c) }))} />
        <p class="app-empty">About {whole(a.monthly * cut)} a month for you.</p>
      </section>
      <section>
        <h3 class="app-heading">Advance <span class="count">{whole(empire(sim).cash)} in the account</span></h3>
        <Choices label="Advance" class="sh-three" value={advance} onPick={setAdvance} options={(['none', 'small', 'big'] as const).map((k) => ({ id: k, name: k === 'none' ? 'None' : money(distro.advanceFor(a, k)), sub: k === 'none' ? undefined : ADVANCE_NAMES[k].split(' ')[0] }))} />
        <p class="app-empty">{advance === 'none' ? 'They get their money every month from the start.' : months === null ? 'At this pace it may never come back.' : `Comes back in about ${count(Math.max(1, months), 'month')}, if they are right about their numbers.`}</p>
      </section>
      <section>
        {!a.refused && <p class={`tf-guess ${guessClass(interest)}`} aria-live="polite">{guess(interest)}</p>}
        <button class="order sh-go" disabled={!!blocked} onClick={() => { if (run(sim.dispatch('offerDistro', { applicationId: id, cut, advance }))) onBack(); }}>{cost > 0 ? `Offer and pay ${money(cost)}` : 'Make the offer'}</button>
        {blocked ? <Problem text={blocked} /> : <p class="app-empty">You get one try. The deal is for a year.</p>}
      </section>
      <section><button class="link-button danger-link" onClick={() => { if (run(sim.dispatch('declineDistro', { applicationId: id }))) onBack(); }}>Turn them down</button></section>
    </div>
  );
}

/** Someone you distribute. */
export function ClientPage({ sim, run, id, backTo, onBack }: PageProps & { id: number }) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const c = sim.distro.client(id);
  if (!c) return <div class="app" ref={top}><p class="app-empty">They are not with you any more.</p></div>;
  return (
    <div class="app" ref={top}>
      <section>
        <p class="detail-title">{c.name}</p>
        <Facts class="row-sub" items={[KIND[c.kind], GENRES[c.genre].name, <span class={moodClass(c.mood)}>{mood(c.mood)}</span>]} />
        <div class="tiles sh-tiles tf-two" role="group" aria-label="Their numbers">
          <Tile label="Makes a month" value={money(c.monthly - (c.monthly % 100))} />
          <Tile label={`Your ${percent(c.cut)}`} value={whole(c.monthly * c.cut)} />
        </div>
      </section>
      <section>
        <ul class="rows">
          <li class="row"><span class="row-main"><span class="row-title">You earned so far</span></span><span class="row-amount">{whole(c.earned)}</span></li>
          {c.advance > 0 && <li class="row"><span class="row-main"><span class="row-title">Advance left to pay back</span><span class="row-sub">Of {money(c.advance)}</span></span><span class="row-amount">{whole(c.owed)}</span></li>}
          <li class="row"><span class="row-main"><span class="row-title">Contract</span></span><span class="row-sub">{timeLeft(c.endsDay - todayOf(sim))}</span></li>
        </ul>
        <p class="app-empty">{c.mood < CLIENTS.stay ? 'They leave when the year is over, or sooner. A better platform or a director helps.' : 'If they are still happy at the end, they stay another year.'}</p>
      </section>
      <section>
        <Confirm label="End the contract" text={c.owed > 0 ? `You lose the ${whole(c.owed)} they still owe you.` : `${c.name} takes their music somewhere else.`} yes="End it" no="Keep them" onYes={() => { if (run(sim.dispatch('dropClient', { clientId: id }))) onBack(); }} />
      </section>
    </div>
  );
}
