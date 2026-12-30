import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import type { Pack } from '../../../sim/business';
import { formatMoney } from '../../../sim/core/money';
import { MINUTES_PER_HOUR } from '../../../sim/core/time';
import { GENRES } from '../../../content/music';
import { PACKS, PACK_KINDS, randomPackName, type PackKind } from '../../../content/packs';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { PhoneInput } from '../../components/PhoneInput';
import { usePhoneBack } from '../back';
import { useDetailScroll } from '../industry/bits';
import { PriceStepper } from './PriceStepper';
import type { Run } from './OfferCard';

const KINDS = Object.keys(PACK_KINDS) as PackKind[];

/** Your drum kits and sample packs in the store. */
export function PacksTab({ sim, run, onNew }: { sim: Simulation; run: Run; onNew: () => void }) {
  const packs = [...sim.state.packs.packs].reverse();
  const fee = sim.beathub.plan().fee;
  const enough = KINDS.some((k) => sim.packs.beats(k).length >= PACKS.minBeats);
  return (
    <div class="app">
      <section>
        <p class="app-empty pack-lead">Cut the sounds out of your finished beats and sell them to other producers. The beats stay in your store.</p>
        <button class="order pack-new" disabled={!enough} onClick={onNew}>Make a pack</button>
        {!enough && <p class="app-empty">You need {PACKS.minBeats} finished beats that aren't in a pack yet.</p>}
      </section>
      {packs.length > 0 && (
        <section>
          <h3 class="app-heading">Your packs</h3>
          <ul class="rows">{packs.map((p) => <PackRow key={p.id} sim={sim} pack={p} run={run} />)}</ul>
          <p class="app-empty">New packs sell best in their first weeks.{fee > 0 && ` The store keeps ${Math.round(fee * 100)}% of each sale on the Free plan.`}</p>
        </section>
      )}
    </div>
  );
}

function PackRow({ sim, pack: p, run }: { sim: Simulation; pack: Pack; run: Run }) {
  return (
    <li class="pack">
      <div class="pack-head">
        <span class="row-main">
          <span class="row-title">{p.title}</span>
          <Facts class="row-sub" items={[PACK_KINDS[p.kind].name, `Quality ${p.quality}`, `${p.sales} sold`]} />
        </span>
        <span class="row-amount in">{formatMoney(p.revenue).replace('.00', '')}</span>
      </div>
      <div class="pack-tools">
        <PriceStepper label={p.title} value={p.price} steps={PACKS.prices} onChange={(price) => run(sim.dispatch('setPackPrice', { packId: p.id, price }))} />
        <button class="link-button pack-toggle" onClick={() => run(sim.dispatch('listPack', { packId: p.id, on: !p.listed }))}>{p.listed ? 'Take off' : 'Put back'}</button>
      </div>
    </li>
  );
}

/** Picks the beats and the name, then you spend an afternoon cutting. */
export function PackMaker({ sim, run, onBack, onStarted }: { sim: Simulation; run: Run; onBack: () => void; onStarted: () => void }) {
  usePhoneBack('your packs', onBack);
  const ref = useDetailScroll();
  const titles = sim.state.packs.packs.map((p) => p.title);
  const [kind, setKindState] = useState<PackKind>(() => KINDS.find((k) => sim.packs.beats(k).length >= PACKS.minBeats) ?? 'drums');
  const [picked, setPicked] = useState<number[]>([]);
  const [title, setTitle] = useState(() => randomPackName(kind, titles));
  const [named, setNamed] = useState(false);
  const beats = sim.packs.beats(kind);
  const chosen = picked.filter((id) => beats.some((b) => b.id === id));
  const setKind = (k: PackKind) => {
    setKindState(k);
    if (!named) setTitle(randomPackName(k, titles));
  };
  const toggle = (id: number) => setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  const full = chosen.length >= PACKS.maxBeats;
  const missing = PACKS.minBeats - chosen.length;
  const blocked = sim.packs.blocker() ?? (missing > 0 ? `Pick ${missing} more beat${missing === 1 ? '' : 's'}.` : !title.trim() ? 'Give it a name.' : null);

  return (
    <div class="app" ref={ref}>
      <section>
        <h3 class="app-heading">What kind?</h3>
        <div class="deal-options pack-kinds" role="radiogroup" aria-label="Kind of pack">
          {KINDS.map((k) => (
            <button key={k} role="radio" aria-checked={kind === k} class="deal-option" onClick={() => setKind(k)}>
              <span class="deal-cash">{PACK_KINDS[k].name}</span>
              <span class="deal-share">{PACK_KINDS[k].what}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 class="app-heading">Beats <span class="count">{chosen.length} of {PACKS.maxBeats}</span></h3>
        {beats.length < PACKS.minBeats && <p class="app-empty">Only {beats.length} left for this kind. Each beat goes into one of each.</p>}
        <ul class="rows">
          {beats.map((b) => {
            const on = chosen.includes(b.id);
            return (
              <li key={b.id}>
                <button class="row row-button pack-beat" role="checkbox" aria-checked={on} disabled={!on && full} onClick={() => toggle(b.id)}>
                  <span class={`grade grade-${b.quality.grade} mini`} aria-label={`Grade ${b.quality.grade}`}>{b.quality.grade}</span>
                  <span class="row-main">
                    <span class="row-title">{b.title}</span>
                    <Facts class="row-sub" items={[GENRES[b.settings.genre].name, `Score ${b.quality.score}`]} />
                  </span>
                  <span class="pack-box">{on && <Icon name="check" />}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3 class="app-heading">Name</h3>
        <PhoneInput label="Pack name" value={title} maxLength={40} onChange={(v) => { setTitle(v); setNamed(true); }}>
          <button class="order quiet pack-dice" aria-label="Random name" title="Random name" onClick={() => { setTitle(randomPackName(kind, [...titles, title])); setNamed(false); }}><Icon name="dice" /></button>
        </PhoneInput>
      </section>

      <section>
        <p class="pack-quality"><span>Expected quality</span><span class="skill-level">{chosen.length ? sim.packs.estimate(chosen) : '–'}</span></p>
        <p class="app-empty">Better beats, more beats and Sound Design make a better pack.</p>
        <button class="order pack-go" disabled={!!blocked}
          onClick={() => { if (run(sim.dispatch('makePack', { kind, beatIds: chosen, title }))) onStarted(); }}>
          Cut the pack, {PACKS.minutes / MINUTES_PER_HOUR} hours
        </button>
        {blocked && <p class="app-empty">{blocked}</p>}
      </section>
    </div>
  );
}
