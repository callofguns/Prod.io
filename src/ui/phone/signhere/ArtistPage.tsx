import { short } from '../../../sim/industry';
import { TRAIT_NAMES } from '../../../content/industry';
import { ISSUES, LABEL_DEALS, RECORDING, SIGNING } from '../../../content/label';
import { Facts } from '../../components/Facts';
import { usePhoneBack } from '../back';
import { dayLabel, Tile } from '../beemi/parts';
import { Face, useDetailScroll } from '../industry/bits';
import { BondHistory, LineChoices } from '../social/bits';
import { money, type TabProps } from '../roomboss/parts';
import { Invite } from './Invite';
import { SongRow } from './Songs';
import { dealWords, History, kindOf, Mood, moodNote, Potential, timeLeft, todayOf, type Go } from './parts';

/** One of your artists: how they feel, their deal and their songs. */
export function ArtistPage({ sim, run, go, contractId, backTo, onBack }: TabProps & { go: (to: Go) => void; contractId: number; backTo: string; onBack: () => void }) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const { label } = sim;
  const c = label.contract(contractId);
  const p = c && sim.industry.person(c.artistId);
  if (!c || !p || c.status === 'ended') {
    const next = p && label.contractWith(p.id);
    return (
      <div class="app" ref={top}>
        <p class="app-empty">{next ? `${p.name} has a new contract. Open them again from your artists.` : `${c?.artist ?? 'This artist'} is no longer on your label.`}</p>
      </div>
    );
  }
  const today = todayOf(sim);
  const songs = [...label.vault(p.id), ...label.planned().filter((s) => s.artistId === p.id), ...label.released(p.id).slice(0, 5)];
  const renewing = c.endsDay - today <= SIGNING.renewDays;
  const issue = c.issue && ISSUES[c.issue.kind];
  const note = moodNote(sim, p.id);
  const full = label.vault(p.id).length >= RECORDING.vault;
  return (
    <div class="app" ref={top}>
      <section class="ind-hero">
        <Face person={p} size={64} />
        <div class="ind-hero-text">
          <h3 class="ind-name">{p.name}</h3>
          <Facts class="ind-meta" items={[kindOf(p), TRAIT_NAMES[p.trait]]} />
          <p class="ind-meta"><Potential value={sim.scouting.potential(p)} /></p>
        </div>
        <button class="order quiet" onClick={() => go({ page: 'chat', personId: p.id })}>Message</button>
      </section>

      {issue && (
        <section class="sh-card sh-card-alert">
          <p class="sh-card-title">{issue.title}</p>
          <LineChoices label="Your answer" options={issue.answers.map((a) => {
            const info = label.answerInfo(c, a.id);
            return { choice: a.id, text: a.label, detail: info.detail, ...(info.blocked ? { blocked: info.blocked } : {}) };
          })} onPick={(answer) => run(sim.dispatch('answerIssue', { contractId: c.id, answer }))} />
        </section>
      )}

      <section>
        <div class="tiles sh-tiles" role="group" aria-label={`${p.name} in numbers`}>
          <Tile label="Listeners" value={short(sim.industry.listeners(p))} />
          <div class="tile"><span class="tile-label">Mood</span><span class="tile-value"><Mood sim={sim} personId={p.id} /></span></div>
        </div>
        {note && <p class="app-empty">{note}</p>}
        {c.promise !== null && c.promise >= today && <p class="app-empty">You promised a release before {dayLabel(c.promise)}.</p>}
      </section>

      <section>
        <h3 class="app-heading">Songs</h3>
        {songs.length === 0 ? <p class="app-empty">Nothing yet. {p.name} is working on the first one. You can also ask them for a session and use one of your beats.</p> : (
          <ul class="ind-list">{songs.map((s) => <SongRow key={s.id} sim={sim} song={s} showArtist={false} onPlan={() => go({ page: 'plan', songId: s.id })} />)}</ul>
        )}
        {full && <p class="app-empty">{RECORDING.vault} songs are waiting, so {p.name} stopped recording. Release one.</p>}
      </section>

      <section>
        <h3 class="app-heading">{LABEL_DEALS[c.kind].name} <span class="count">{timeLeft(c.endsDay - today)}</span></h3>
        <p class="app-empty">{dealWords(c)}</p>
        <ul class="rows sh-deal">
          <li class="row">
            <span class="row-main"><span class="row-title">{c.balance >= 1 ? 'Still pays back' : 'Paid back'}</span><span class="row-sub">{c.balance >= 1
              ? c.kind === 'split' ? 'Your costs. They come off before you share.' : 'Advance and costs. Comes out of their share before they get paid.'
              : 'Advance and costs are covered. They get their full share.'}</span></span>
            <span class="row-amount">{money(Math.round(c.balance / 100) * 100)}</span>
          </li>
          <li class="row"><span class="row-main"><span class="row-title">Their songs brought in</span><span class="row-sub">Counted on the 1st of each month</span></span><span class="row-amount">{money(c.received)}</span></li>
          <li class="row"><span class="row-main"><span class="row-title">You paid them</span><span class="row-sub">On top of the {money(c.advance)} advance</span></span><span class="row-amount">{money(c.paid)}</span></li>
          {c.unpaid > 0 && <li class="row"><span class="row-main"><span class="row-title sh-bad">You still owe them</span></span><span class="row-amount">{money(c.unpaid)}</span></li>}
        </ul>
      </section>

      {renewing && (
        <section>
          <h3 class="app-heading">A new contract</h3>
          <p class="app-empty">This one ends on {dayLabel(c.endsDay)}. Agree on a new one before that or they leave.</p>
          <Invite sim={sim} run={run} person={p} renew />
        </section>
      )}

      <section>
        <h3 class="app-heading">Monthly listeners</h3>
        <History sim={sim} person={p} />
      </section>
      <BondHistory sim={sim} personId={p.id} name={p.name} />
    </div>
  );
}
