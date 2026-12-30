import { useState } from 'preact/hooks';
import { short } from '../../../sim/industry';
import { GENRES } from '../../../content/music';
import { CAMPAIGN, CHANNEL_IDS, CHANNELS, fitWord, LABEL_DEALS, type CampaignSplit, type ChannelId } from '../../../content/label';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { usePhoneBack } from '../back';
import { dayLabel, Tile } from '../beemi/parts';
import { Demo, SongGrade } from '../beemi/Releases';
import { useDetailScroll } from '../industry/bits';
import { money, type TabProps } from '../roomboss/parts';
import { todayOf, type Go } from './parts';

const EVEN = Object.fromEntries(CHANNEL_IDS.map((id) => [id, 100 / CHANNEL_IDS.length])) as CampaignSplit;

/** Plan a release: the Friday, the budget and where the money goes. */
export function PlanPage({ sim, run, songId, backTo, onBack }: TabProps & { go: (to: Go) => void; songId: number; backTo: string; onBack: () => void }) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const { label } = sim;
  const s = sim.state.label;
  const song = label.song(songId);
  const [pickedDay, setDay] = useState<number | null>(null);
  const [picked, setBudget] = useState<number>(CAMPAIGN.budgets[s.cash >= CAMPAIGN.budgets[2]! * 2 ? 2 : s.cash >= CAMPAIGN.budgets[1]! * 2 ? 1 : 0]!);
  const [split, setSplit] = useState<CampaignSplit>(EVEN);
  const [asking, setAsking] = useState(false);
  if (song?.status !== 'vault') return <div class="app" ref={top}><p class="app-empty">This song already has a date.</p></div>;

  const today = todayOf(sim);
  const fridays = label.fridays();
  const taken = (day: number) => label.planned().some((x) => x.artistId === song.artistId && x.day === day);
  // Days pass while the page is open: fall back when a choice is gone.
  const free = fridays.filter((f) => !taken(f));
  const day = pickedDay !== null && free.includes(pickedDay) ? pickedDay : free[0];
  const budget = picked <= s.cash ? picked : 0;
  const left = 100 - CHANNEL_IDS.reduce((t, id) => t + split[id], 0);
  const [low, high] = label.forecast(song, budget, split);
  const blocked = label.planBlocker(song);
  const back = LABEL_DEALS[label.contract(song.contractId)!.kind].campaign;
  const step = (id: ChannelId, by: number) => setSplit({ ...split, [id]: split[id] + by });
  const go = () => {
    if (day !== undefined && run(sim.dispatch('planLabelRelease', { songId, day, budget, split }))) onBack();
  };
  return (
    <div class="app" ref={top}>
      <section class="ind-hero">
        <Demo id={song.id} size={60} />
        <div class="ind-hero-text">
          <h3 class="ind-name">{song.title}</h3>
          <p class="ind-meta">{song.artist}</p>
          <Facts class="ind-meta" items={[GENRES[song.genre].name, (song.beatId !== null || song.store) && 'On your beat']} />
        </div>
        <SongGrade quality={song.quality} />
      </section>

      <section>
        <h3 class="app-heading">Which Friday?</h3>
        <div class="sh-three" role="radiogroup" aria-label="Release date">
          {fridays.map((f) => (
            <button key={f} role="radio" aria-checked={f === day} class="deal-option" disabled={taken(f)} onClick={() => setDay(f)}>
              <span class="deal-cash">{dayLabel(f)}</span><span class="deal-share">{taken(f) ? 'Taken' : `${f - today} days`}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 class="app-heading">Campaign <span class="count">{money(s.cash)} in the account</span></h3>
        <div class="sh-budgets" role="radiogroup" aria-label="Budget">
          {CAMPAIGN.budgets.map((b) => (
            <button key={b} role="radio" aria-checked={b === budget} class="deal-option" disabled={b > s.cash} onClick={() => setBudget(b)}>
              <span class="deal-cash">{b === 0 ? 'None' : money(b)}</span>
            </button>
          ))}
        </div>
        <p class="app-empty">{budget === 0 ? `It comes out without any help, and ${song.artist} will notice.` : back === 1 ? 'Comes off the top before you two share.' : `${song.artist} pays half of it back out of their share.`}</p>
      </section>

      {budget > 0 && (
        <section>
          <h3 class="app-heading">Where does it go? {left !== 0 && <span class="sh-left">{left}% left to give</span>}</h3>
          <ul class="rows">
            {CHANNEL_IDS.map((id) => {
              const fit = label.fit(song, id);
              const word = fitWord(fit.value);
              return (
                <li key={id} class="row sh-channel">
                  <span class="row-main">
                    <span class="row-title">{CHANNELS[id].name} <span class={`sh-fit ${word === 'Weak' ? 'sh-bad' : word === 'Okay' ? '' : 'sh-good'}`}>{word}</span></span>
                    <span class="row-sub">{fit.why}</span>
                  </span>
                  <span class="price-stepper">
                    <button class="step" aria-label={`Less for ${CHANNELS[id].name}`} disabled={split[id] === 0} onClick={() => step(id, -CAMPAIGN.step)}><Icon name="minus" /></button>
                    <span class="price-value sh-part" aria-live="polite">{split[id]}%</span>
                    <button class="step" aria-label={`More for ${CHANNELS[id].name}`} disabled={left < CAMPAIGN.step} onClick={() => step(id, CAMPAIGN.step)}><Icon name="plus" /></button>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <div class="tiles sh-tiles sh-sum" role="group" aria-label="Your plan">
          <Tile label="Plays in the first week" value={`${short(low)} to ${short(high)}`} />
          <Tile label="Cost" value={money(budget)} />
        </div>
        <button class="order sh-go" disabled={!!blocked || day === undefined || (budget > 0 && left !== 0)} onClick={go}>
          {day === undefined ? 'No free Friday' : budget > 0 && left !== 0 ? 'Give out the whole budget' : `Release on ${dayLabel(day)}`}
        </button>
        {blocked && <p class="app-empty">{blocked}</p>}
      </section>

      <section>
        {asking ? (
          <div class="rb-ask">
            <p class="app-empty">The song is gone for good, and {song.artist} won't be happy about it.</p>
            <div class="offer-actions">
              <button class="ghost-button danger-link" onClick={() => { if (run(sim.dispatch('scrapLabelSong', { songId }))) onBack(); }}>Scrap it</button>
              <button class="ghost-button" onClick={() => setAsking(false)}>Keep it</button>
            </div>
          </div>
        ) : <button class="link-button danger-link" onClick={() => setAsking(true)}>Scrap this song</button>}
      </section>
    </div>
  );
}
