import { useState } from 'preact/hooks';
import { COMPANIES, JOBS, MERCH, MGMT } from '../../../content/empire';
import { short } from '../../../sim/industry';
import { TRAIT_NAMES } from '../../../content/industry';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { usePhoneBack } from '../back';
import { Face, useDetailScroll } from '../industry/bits';
import { count, Level, money } from '../roomboss/parts';
import { kindOf, Mood, percent, timeLeft, todayOf } from '../signhere/parts';
import { Choices, Confirm, dropLine, empire, guess, guessClass, inDays, Problem, RunBy, StartCompany, whole, type PageProps, type TabBody } from './parts';

const tiredClass = (t: number) => (t >= MGMT.tired ? 'sh-bad' : t < 30 ? 'sh-good' : '');

/** The artists you manage, their jobs, and merch for everyone who is yours. */
export function ArtistsTab({ sim, run, go }: TabBody) {
  const { mgmt } = sim;
  const s = empire(sim);
  const today = todayOf(sim);
  if (!mgmt.active()) {
    return (
      <StartCompany sim={sim} run={run} company="mgmt">
        <p class="detail-title">Management</p>
        <p class="app-empty">{COMPANIES.mgmt.what} They can be on any label. You find them shows, brand deals and tours.</p>
      </StartCompany>
    );
  }
  const slots = mgmt.slots();
  const room = s.managed.length < slots;
  const people = room ? mgmt.candidates().slice(0, 15) : [];
  const merch = mgmt.merchFor();
  return (
    <>
      <RunBy sim={sim} role="mgmt" go={go} />
      <section>
        <h3 class="app-heading">You manage <span class="count">{s.managed.length} of {slots}</span></h3>
        {s.managed.length === 0 ? <p class="app-empty">Nobody yet. Artists only let people they trust handle their career, so start with friends.</p> : (
          <ul class="ind-list">
            {s.managed.map((m) => {
              const p = sim.industry.person(m.personId);
              if (!p) return null;
              return (
                <li key={m.id}>
                  <button class="ind-row" onClick={() => go({ page: 'managed', id: m.id })}>
                    <Face person={p} />
                    <span class="ind-main">
                      <span class="ind-title">{p.name}</span>
                      <Facts class="ind-sub" items={[<span class={tiredClass(m.tired)}>{mgmt.tiredWord(m)}</span>, `You made ${whole(m.earned)}`]} />
                      {m.jobs.length > 0 && <span class="ind-sub sh-new">{count(m.jobs.length, 'job offer')}</span>}
                    </span>
                    <Icon name="right" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section>
        <h3 class="app-heading">Merch</h3>
        {s.drops.length > 0 && (
          <ul class="rows">
            {s.drops.map((d) => (
              <li key={d.id} class="row">
                <span class="row-main">
                  <span class="row-title">{d.artist}: {MERCH[d.item].name.toLowerCase()}</span>
                  <Facts class="row-sub" items={d.readyDay > today ? [`On sale ${inDays(d.readyDay - today)}`] : d.left === 0 ? ['Sold out'] : [dropLine(d), money(d.price)]} />
                </span>
                <span class={`row-amount ${d.revenue >= d.cost ? 'in' : ''}`}>{whole(d.revenue)}</span>
              </li>
            ))}
          </ul>
        )}
        {merch.length === 0 ? <p class="app-empty">You can make merch for the artists you manage and the ones on your label.</p> : (
          <>
            <p class="app-empty">Make something new for:</p>
            <ul class="ind-list">
              {merch.map((p) => (
                <li key={p.id}>
                  <button class="ind-row" onClick={() => go({ page: 'merch', personId: p.id })}>
                    <Face person={p} size={28} />
                    <span class="ind-main"><span class="ind-title">{p.name}</span></span>
                    <span class="ind-end"><span>{short(sim.industry.listeners(p))}</span><span class="sh-small">listeners</span></span>
                    <Icon name="right" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <section>
        <h3 class="app-heading">Could use a manager</h3>
        {!room ? <p class="app-empty">You look after as many artists as you can. A better Management skill or a director makes room for more.</p>
          : people.length === 0 ? <p class="app-empty">Get to know some artists first. Write to them, or have them over.</p> : (
            <ul class="ind-list">
              {people.map((x) => (
                <li key={x.person.id}>
                  <button class="ind-row" onClick={() => go({ page: 'ask', personId: x.person.id })}>
                    <Face person={x.person} />
                    <span class="ind-main">
                      <span class="ind-title">{x.person.name}</span>
                      <span class={`ind-sub ${x.again ? '' : askClass(x.interest)}`}>{x.again ? `Said no. Ask again ${inDays(x.again - today)}` : askWord(x.interest)}</span>
                    </span>
                    <span class="ind-end"><span>{short(sim.industry.listeners(x.person))}</span><span class="sh-small">listeners</span></span>
                    <Icon name="right" />
                  </button>
                </li>
              ))}
            </ul>
          )}
      </section>
    </>
  );
}

const askWord = (i: number) => (i >= 62 ? 'Would like that' : i >= 43 ? 'Might say yes' : 'Not yet');
const askClass = guessClass;

/** Ask someone to let you handle their career. */
export function AskPage({ sim, run, personId, backTo, onBack }: PageProps & { personId: number }) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const [cut, setCut] = useState<number>(MGMT.cuts[0]);
  const p = sim.industry.person(personId);
  if (!p?.active) return <div class="app" ref={top}><p class="app-empty">They stopped making music.</p></div>;
  const interest = sim.mgmt.interest(p, cut);
  const blocked = sim.mgmt.askBlocker(p);
  const likes = (Object.keys(JOBS) as (keyof typeof JOBS)[]).filter((k) => sim.mgmt.taste(p, k) > 0).map((k) => JOBS[k].name.toLowerCase());
  const far = p.fame > sim.mgmt.reach();
  return (
    <div class="app" ref={top}>
      <section class="ind-hero">
        <Face person={p} size={60} />
        <div class="ind-hero-text">
          <h3 class="ind-name">{p.name}</h3>
          <p class="ind-meta">{kindOf(p)}</p>
          <Facts class="ind-meta" items={[`${short(sim.industry.listeners(p))} listeners`, sim.industry.labelName(p)]} />
        </div>
      </section>
      <section>
        <ul class="rows">
          <li class="row"><span class="row-main"><span class="row-title">Personality</span></span><span class="row-amount">{TRAIT_NAMES[p.trait]}</span></li>
          <li class="row"><span class="row-main"><span class="row-title">How they feel about you</span></span><span class="row-amount"><Mood sim={sim} personId={p.id} /></span></li>
        </ul>
        {likes.length > 0 && <p class="app-empty">Likes this kind of work: {likes.join(', ')}.</p>}
        {far && <p class="app-empty sh-block">They are bigger than the artists you have worked with so far.</p>}
      </section>
      <section>
        <h3 class="app-heading">Your part of what they earn</h3>
        <Choices label="Your part" class="sh-two" value={cut} onPick={setCut} options={MGMT.cuts.map((c) => ({ id: c as number, name: percent(c) }))} />
        {!blocked && <p class={`tf-guess ${guessClass(interest)}`} aria-live="polite">{interest < 43 ? "They don't trust you with this yet" : guess(interest)}</p>}
        <button class="order sh-go" disabled={!!blocked} onClick={() => { if (run(sim.dispatch('askToManage', { personId, cut }))) onBack(); }}>Ask {p.name}</button>
        {blocked ? <Problem text={blocked} /> : <p class="app-empty">For one year. If they say no, you can ask again in {Math.round(MGMT.againDays / 7)} weeks.</p>}
      </section>
    </div>
  );
}

/** An artist you manage: how they are doing and which jobs are on the table. */
export function ManagedPage({ sim, run, go, id, backTo, onBack }: PageProps & { id: number }) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const { mgmt } = sim;
  const m = mgmt.managed(id);
  const p = m && sim.industry.person(m.personId);
  if (!m || !p) return <div class="app" ref={top}><p class="app-empty">You don't manage them any more.</p></div>;
  const today = todayOf(sim);
  const answer = (jobId: number, how: 'yes' | 'no' | 'push') => run(sim.dispatch('answerJob', { managedId: id, jobId, answer: how }));
  return (
    <div class="app" ref={top}>
      <section>
        <div class="ind-hero">
          <Face person={p} size={60} />
          <div class="ind-hero-text">
            <h3 class="ind-name">{p.name}</h3>
            <p class="ind-meta">{kindOf(p)}</p>
            <Facts class="ind-meta" items={[<Mood sim={sim} personId={p.id} />, timeLeft(m.endsDay - today)]} />
          </div>
        </div>
      </section>
      <section>
        <div class="rb-sound"><h3 class="app-heading">Tiredness</h3><span class={`tf-word ${tiredClass(m.tired)}`}>{mgmt.tiredWord(m)}</span></div>
        <Level label="How tired they are" value={m.tired} />
        <p class="app-empty">{m.tired >= MGMT.burnt ? "They can't work until they've had some rest." : m.tired >= MGMT.tired ? 'More work now does less for them, and they will be annoyed.' : 'Every job costs energy. Free weeks bring it back.'}</p>
      </section>
      <section>
        <h3 class="app-heading">Job offers</h3>
        {m.jobs.length === 0 ? <p class="app-empty">Nothing right now. {p.name} makes some money with small jobs in the meantime.</p> : (
          <ul class="rows">
            {m.jobs.map((j) => {
              const taste = mgmt.taste(p, j.kind);
              const blocked = mgmt.jobBlocker(m, j);
              return (
                <li key={j.id} class="tf-job">
                  <div class="rb-gear-head">
                    <span class="row-title">{JOBS[j.kind].name}</span>
                    <span class="row-amount">{money(j.fee)}</span>
                  </div>
                  <p class="row-sub">{j.from}: {j.what.charAt(0).toLowerCase() + j.what.slice(1)}</p>
                  <Facts class="row-sub" items={[
                    `Your part ${whole(j.fee * m.cut)}`, `Answer ${inDays(j.untilDay - today)}`,
                    JOBS[j.kind].tires >= 30 ? 'Very tiring' : JOBS[j.kind].tires >= 12 ? 'Tiring' : 'Easy work',
                  ]} />
                  {taste !== 0 && <p class={`row-sub tf-match ${taste > 0 ? 'sh-good' : 'sh-bad'}`}>{taste > 1 ? 'They love this kind of thing' : taste > 0 ? 'They like this kind of thing' : taste < -1 ? 'They hate this kind of thing' : "They don't like this kind of thing"}</p>}
                  <div class="tf-answers">
                    <button class="order quiet" disabled={!!blocked} title={blocked ?? undefined} onClick={() => answer(j.id, 'yes')}>Take it</button>
                    {!j.pushed && <button class="order quiet" onClick={() => answer(j.id, 'push')}>Ask for more</button>}
                    <button class="order quiet" onClick={() => answer(j.id, 'no')}>No</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {m.jobs.some((j) => !j.pushed) && <p class="app-empty">Asking for more works {percent(mgmt.pushOdds())} of the time and brings {Math.round((MGMT.push.more - 1) * 100)}% extra. If not, the job is gone.</p>}
      </section>
      <section>
        <ul class="rows">
          <li class="row"><span class="row-main"><span class="row-title">Earned through you</span></span><span class="row-amount">{whole(m.made)}</span></li>
          <li class="row"><span class="row-main"><span class="row-title">Your {percent(m.cut)}</span></span><span class="row-amount in">{whole(m.earned)}</span></li>
        </ul>
        <div class="tf-end"><button class="order quiet" onClick={() => go({ page: 'merch', personId: p.id })}>Make merch</button></div>
      </section>
      <section>
        <Confirm label="Stop managing them" text={`${p.name} won't be happy, and you may not get another chance.`} yes="Stop" no="Keep going" onYes={() => { if (run(sim.dispatch('dropManaged', { managedId: id }))) onBack(); }} />
      </section>
    </div>
  );
}
