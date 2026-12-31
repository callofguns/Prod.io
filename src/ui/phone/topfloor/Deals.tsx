import { useState } from 'preact/hooks';
import { BRIEFS, COMPANIES, matchWord, MOOD_NAMES } from '../../../content/empire';
import { GENRES } from '../../../content/music';
import { refKey } from '../../../sim/systems/PublishingSystem';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { usePhoneBack } from '../back';
import { dayLabel } from '../beemi/parts';
import { SongGrade } from '../beemi/Releases';
import { useDetailScroll } from '../industry/bits';
import { count, money } from '../roomboss/parts';
import { percent, todayOf } from '../signhere/parts';
import { empire, inDays, RunBy, StartCompany, type PageProps, type TabBody } from './parts';

const matchClass = (m: number) => (m >= 70 ? 'sh-good' : m >= 52 ? '' : 'sh-bad');
const SHOWN = 12;

/** Movies, shows, games and ads that look for a song. */
export function DealsTab({ sim, run, go }: TabBody) {
  const s = empire(sim);
  const today = todayOf(sim);
  if (!sim.publishing.active()) {
    return (
      <StartCompany sim={sim} run={run} company="publishing">
        <p class="detail-title">Publishing</p>
        <p class="app-empty">{COMPANIES.publishing.what} A good match wins the fee, and people look up the song afterwards.</p>
        {sim.label.active() && <p class="app-empty">It also collects songwriting money for your label's songs that nobody collects now.</p>}
      </StartCompany>
    );
  }
  const open = s.briefs.filter((b) => !b.pitch);
  const sent = s.briefs.filter((b) => b.pitch);
  const results = [...s.placements].reverse().slice(0, 12);
  const won = s.placements.filter((p) => p.won);
  return (
    <>
      <RunBy sim={sim} role="publishing" go={go} />
      <section>
        <h3 class="app-heading">Looking for a song</h3>
        {open.length === 0 ? <p class="app-empty">Nothing right now. New briefs come in twice a week.</p> : (
          <ul class="ind-list">
            {[...open].sort((a, b) => b.fee - a.fee).map((b) => (
              <li key={b.id}>
                <button class="ind-row" onClick={() => go({ page: 'brief', id: b.id })}>
                  <span class="ind-main">
                    <span class="ind-title">{b.client}</span>
                    <Facts class="ind-sub" items={[BRIEFS[b.kind].name, GENRES[b.genre].name, MOOD_NAMES[b.mood]]} />
                    <span class="ind-sub">Closes {inDays(b.untilDay - today)}</span>
                  </span>
                  <span class="ind-end"><span>{money(b.fee)}</span></span>
                  <Icon name="right" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {sent.length > 0 && (
        <section>
          <h3 class="app-heading">Waiting for an answer</h3>
          <ul class="rows">
            {sent.map((b) => (
              <li key={b.id} class="row">
                <span class="row-main"><span class="row-title">{b.pitch!.title}</span><Facts class="row-sub" items={[b.client, matchWord(b.pitch!.match), `Answer ${inDays(b.pitch!.answerDay - today)}`]} /></span>
                <span class="row-amount">{money(b.fee)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3 class="app-heading">Results {won.length > 0 && <span class="count">{won.length} won</span>}</h3>
        {results.length === 0 ? <p class="app-empty">You haven't pitched anything yet.</p> : (
          <ul class="rows">
            {results.map((p) => (
              <li key={p.id} class="row">
                <span class="row-main"><span class="row-title">{p.title}</span><Facts class="row-sub" items={[p.client, dayLabel(p.day)]} /></span>
                <span class={`row-amount ${p.won ? 'in' : ''}`}>{p.won ? money(p.fee) : 'No'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {sim.label.active() && (
        <section>
          <h3 class="app-heading">Songwriting money</h3>
          <p class="app-empty">Your label's songs made {money(Math.floor(s.songwriting))} since the 1st. It comes in on the next one.</p>
        </section>
      )}
    </>
  );
}

/** One brief: what they need, and what you own that could be it. */
export function BriefPage({ sim, run, id, backTo, onBack }: PageProps & { id: number }) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const [picked, setPicked] = useState<string | null>(null);
  const { publishing } = sim;
  const b = publishing.brief(id);
  if (!b || b.pitch) return <div class="app" ref={top}><p class="app-empty">{b ? 'You already sent them a song.' : 'They picked a song.'}</p></div>;
  const all = publishing.options(b);
  const best = all[0];
  const chosen = all.find((o) => refKey(o.work.ref) === picked) ?? best;
  const share = chosen ? publishing.artistShare(chosen.work.ref) : 0;
  const busy = publishing.works().length - all.length;
  return (
    <div class="app" ref={top}>
      <section>
        <p class="detail-title">{b.client}</p>
        <Facts class="row-sub" items={[BRIEFS[b.kind].name, `Closes ${inDays(b.untilDay - todayOf(sim))}`]} />
        <p class="sh-quote">"We need music for this: {b.scene}."</p>
        <ul class="rows tf-needs">
          <li class="row"><span class="row-main"><span class="row-title">Sound</span></span><span class="row-amount">{GENRES[b.genre].name}</span></li>
          <li class="row"><span class="row-main"><span class="row-title">Feeling</span></span><span class="row-amount">{MOOD_NAMES[b.mood]}</span></li>
          <li class="row"><span class="row-main"><span class="row-title">Quality</span></span><span class="row-amount">{b.quality} or better</span></li>
          <li class="row"><span class="row-main"><span class="row-title">Fee</span></span><span class="row-amount in">{money(b.fee)}</span></li>
        </ul>
      </section>
      <section>
        <h3 class="app-heading">What do you send?</h3>
        {all.length === 0 ? <p class="app-empty">You have nothing to pitch. Make a beat or a song first.</p> : (
          <div role="radiogroup" aria-label="Song to pitch" class="tf-works">
            {all.slice(0, SHOWN).map(({ work, match }) => (
              <button key={refKey(work.ref)} role="radio" aria-checked={work === chosen?.work} class="row row-button tf-pick" onClick={() => setPicked(refKey(work.ref))}>
                <span class="pack-box">{work === chosen?.work && <Icon name="check" />}</span>
                <span class="row-main">
                  <span class="row-title">{work.title}</span>
                  <Facts class="row-sub" items={[work.artist ?? 'Beat', GENRES[work.genre].name, MOOD_NAMES[work.mood]]} />
                  <span class={`row-sub tf-match ${matchClass(match)}`}>{matchWord(match)}</span>
                </span>
                <SongGrade quality={work.quality} />
              </button>
            ))}
          </div>
        )}
        {busy > 0 && <p class="app-empty">{count(busy, 'more is', 'more are')} out on another pitch or still in use.</p>}
      </section>
      {chosen && (
        <section>
          <button class="order sh-go" onClick={() => { if (run(sim.dispatch('pitchBrief', { briefId: id, ref: chosen.work.ref }))) onBack(); }}>Send it</button>
          <p class="app-empty">{percent(publishing.chance(chosen.match))} chance. {share > 0 ? `${chosen.work.artist} gets ${percent(share)} of the fee.` : 'The whole fee is yours.'}</p>
        </section>
      )}
    </div>
  );
}
