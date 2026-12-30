import { useState } from 'preact/hooks';
import { short } from '../../../sim/industry';
import { ISSUES, LABEL } from '../../../content/label';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { PhoneInput } from '../../components/PhoneInput';
import { Tile } from '../beemi/parts';
import { Face } from '../industry/bits';
import { count, type TabProps } from '../roomboss/parts';
import { Mood, timeLeft, todayOf, type Go } from './parts';

/** The label at a glance and everyone signed to it. */
export function ArtistsTab({ sim, run, go, onScout }: TabProps & { go: (to: Go) => void; onScout: () => void }) {
  const { label } = sim;
  const s = sim.state.label;
  const roster = label.roster();
  const slots = label.slots();
  const today = todayOf(sim);
  const [name, setName] = useState<string | null>(null);
  return (
    <>
      <section>
        {name === null ? (
          <div class="rb-name">
            <p class="detail-title">{s.name}</p>
            <button class="link-button" onClick={() => setName(s.name)}>Rename</button>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); if (run(sim.dispatch('renameLabel', { name }))) setName(null); }}>
            <PhoneInput label="Label name" value={name} maxLength={LABEL.nameMax} onChange={setName}>
              <button type="submit" class="order quiet" disabled={!name.trim()}>Save</button>
            </PhoneInput>
          </form>
        )}
        <div class="tiles sh-tiles" role="group" aria-label="Your label so far">
          <Tile label="Streams" value={short(s.totalStreams)} />
          <Tile label="Released" value={String(label.released().length)} />
          <Tile label="Best chart" value={s.bestRank === null ? 'None' : `#${s.bestRank}`} />
        </div>
      </section>
      <section>
        <h3 class="app-heading">Your artists <span class="count">{roster.length} of {slots}</span></h3>
        {roster.length === 0 ? (
          <>
            <p class="app-empty">Nobody yet. Find someone good that few people know, invite them to your studio and agree on a deal.</p>
            <button class="order sh-go" onClick={onScout}>Look for artists</button>
          </>
        ) : (
          <ul class="ind-list">
            {roster.map(({ contract: c, person: p }) => {
              const waiting = label.vault(p.id).length;
              return (
                <li key={c.id}>
                  <button class="ind-row" onClick={() => go({ page: 'artist', contractId: c.id })}>
                    <Face person={p} />
                    <span class="ind-main">
                      <span class="ind-title">{p.name}</span>
                      <Facts class="ind-sub" items={[<Mood key="m" sim={sim} personId={p.id} />, timeLeft(c.endsDay - today)]} />
                      {c.issue ? <span class="ind-sub sh-alert">{ISSUES[c.issue.kind].title}</span> : waiting > 0 && <span class="ind-sub sh-new">{count(waiting, 'song')} waiting for a date</span>}
                    </span>
                    <span class="ind-end"><span>{short(sim.industry.listeners(p))}</span><span class="sh-small">listeners</span></span>
                    <Icon name="right" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {roster.length > 0 && <p class="app-empty">{roster.length < slots ? `You can look after ${count(slots - roster.length, 'more artist', 'more artists')}.` : 'You look after as many artists as you can. See Team for how to get room for more.'}</p>}
      </section>
    </>
  );
}
