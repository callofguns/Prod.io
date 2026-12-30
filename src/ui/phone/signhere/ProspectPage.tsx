import { short } from '../../../sim/industry';
import { TRAIT_NAMES } from '../../../content/industry';
import { LABEL_DEAL_IDS, LABEL_DEALS, SIGNING } from '../../../content/label';
import { Facts } from '../../components/Facts';
import { usePhoneBack } from '../back';
import { Cover, Face, useDetailScroll } from '../industry/bits';
import { Bond } from '../social/bits';
import { money, type TabProps } from '../roomboss/parts';
import { Invite } from './Invite';
import { dealWords, History, kindOf, Listeners, Potential, type Go } from './parts';

const feeling = (interest: number) => (interest >= 72 ? { word: 'Would love it', tone: 'sh-good' } : interest >= SIGNING.sign ? { word: 'Would sign', tone: 'sh-good' }
  : interest >= SIGNING.sign - 12 ? { word: 'Not quite', tone: '' } : { word: 'No way', tone: 'sh-bad' });

/** Someone you might sign: numbers, how good they could get, and what they'd want. */
export function ProspectPage({ sim, run, go, personId, backTo, onBack }: TabProps & { go: (to: Go) => void; personId: number; backTo: string; onBack: () => void }) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const { scouting } = sim;
  const p = sim.industry.person(personId);
  if (!p?.active) return <div class="app" ref={top}><p class="app-empty">This artist stopped making music.</p></div>;
  const x = scouting.prospect(p);
  const songs = sim.industry.songsOf(p.id).filter((s) => s.artistId === p.id).slice(0, 4);
  const cost = scouting.reportCost();
  const blocked = scouting.reportBlocker(p);
  const signed = sim.label.signed(p);
  return (
    <div class="app" ref={top}>
      <section class="ind-hero">
        <Face person={p} size={64} />
        <div class="ind-hero-text">
          <h3 class="ind-name">{p.name}</h3>
          <Facts class="ind-meta" items={[kindOf(p), TRAIT_NAMES[p.trait]]} />
          <p class="ind-meta sh-bond"><Bond sim={sim} personId={p.id} /></p>
        </div>
        <button class="order quiet" onClick={() => go({ page: 'chat', personId: p.id })}>Message</button>
      </section>

      <section>
        <h3 class="app-heading sh-split-head">Monthly listeners <Listeners sim={sim} person={p} growth={x.growth} /></h3>
        <History sim={sim} person={p} />
      </section>

      <section>
        <h3 class="app-heading">How good could they get?</h3>
        {x.potential !== null ? <p class="sh-potential-line"><Potential value={x.potential} /></p> : (
          <div class="sh-line">
            <p class="app-empty">{cost > 0 ? 'The numbers only show today. A report tells you how far they can go.' : 'Your scout can tell you how far they can go.'}</p>
            <button class="order quiet" disabled={!!blocked} onClick={() => run(sim.dispatch('orderReport', { personId: p.id }))}>{cost > 0 ? `Report, ${money(cost)}` : 'Ask'}</button>
          </div>
        )}
        {x.potential === null && blocked && <p class="app-empty">{blocked}</p>}
      </section>

      {signed ? <p class="app-empty">{p.name} is on your label.</p> : p.label ? <p class="app-empty">{p.name} is signed to {sim.industry.labelName(p)}.</p> : (
        <>
          <section>
            <h3 class="app-heading">Talk about a deal</h3>
            <p class="app-empty">{x.chance === 'yes' ? 'They would come and hear you out.' : x.chance === 'maybe' ? 'They might come. They might also say no, and then you have to wait two weeks.' : `${sim.state.label.name} is too small for them. They will say no, unless you become good friends.`}</p>
            <Invite sim={sim} run={run} person={p} />
          </section>
          <section>
            <h3 class="app-heading">What they think of each deal</h3>
            <ul class="rows">
              {LABEL_DEAL_IDS.map((id) => {
                const t = scouting.terms(p, id);
                const f = feeling(scouting.interest(p, id));
                return (
                  <li key={id} class="row sh-offer">
                    <span class="row-main"><span class="row-title">{LABEL_DEALS[id].name}</span><span class="row-sub">{dealWords(t)}</span></span>
                    <span class="sh-offer-end"><span class="row-amount">{money(t.advance)}</span><span class={`row-sub ${f.tone}`}>{f.word}</span></span>
                  </li>
                );
              })}
            </ul>
            <p class="app-empty">The amount is the advance: money you pay when they sign. They pay it back out of their share.</p>
          </section>
        </>
      )}

      {songs.length > 0 && (
        <section>
          <h3 class="app-heading">Songs</h3>
          <ul class="ind-list">
            {songs.map((s) => (
              <li key={s.id} class="ind-row"><Cover song={s} /><span class="ind-main"><span class="ind-title">{s.title}</span></span><span class="ind-end"><span>{short(s.streams)}</span></span></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
