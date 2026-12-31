import { useState } from 'preact/hooks';
import { CLUB, FESTIVAL, TICKETS } from '../../../content/empire';
import { GENRES } from '../../../content/music';
import type { Person } from '../../../sim/industry';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { usePhoneBack } from '../back';
import { dayLabel, Tile } from '../beemi/parts';
import { Face, useDetailScroll } from '../industry/bits';
import { count, money } from '../roomboss/parts';
import { todayOf } from '../signhere/parts';
import { Choices, empire, Problem, weekday, whole, type PageProps } from './parts';

const n = (v: number) => v.toLocaleString('en-US');
const signed = (c: number) => (c < 0 ? `−${money(-c)}` : money(c));
const tidy = (c: number) => Math.round(c / (Math.abs(c) >= 1_000_000 ? 10_000 : 1_000)) * (Math.abs(c) >= 1_000_000 ? 10_000 : 1_000);
const SHOWN = 40;

/** Plan a show, or the festival: the date, who plays, the ticket and the promo. */
export function ShowPage({ sim, run, festival, backTo, onBack }: PageProps & { festival: boolean }) {
  const { club } = sim;
  const [pickedDay, setDay] = useState<number | null>(null);
  const [ids, setIds] = useState<number[]>([]);
  const [picking, setPicking] = useState(false);
  const [pickedTicket, setTicket] = useState<number | null>(null);
  const [promo, setPromo] = useState<number>((festival ? FESTIVAL.promos : CLUB.promos)[festival ? 0 : 1]!);
  const [stage, setStage] = useState(0);
  const days = club.dates(festival);
  const day = pickedDay !== null && days.includes(pickedDay) ? pickedDay : days[0]!;
  const max = festival ? FESTIVAL.acts : CLUB.supports + 1;
  const acts = ids.flatMap((id) => sim.industry.person(id) ?? []).sort((a, b) => b.fame - a.fame);
  if (picking) {
    return <PickAct sim={sim} festival={festival} day={day} taken={ids} onBack={() => setPicking(false)} onPick={(p) => { setIds([...ids, p.id]); setPicking(false); }} />;
  }
  const fair = club.fairTicket(acts, festival, stage);
  const near = [...TICKETS].reverse().find((t) => t <= fair * 1.08) ?? TICKETS[0]!;
  const ticket = pickedTicket ?? near;
  const at = TICKETS.indexOf(ticket);
  const plan = { festival, day, acts, ticket, promo, stage };
  const f = club.forecast(plan);
  const cap = club.capacity(plan);
  const blocked = club.planBlocker(plan);
  const word = ticket > fair * 1.25 ? 'Expensive for this' : ticket < fair * 0.75 ? 'A bargain' : 'A fair price';
  const close = !festival && club.upcoming().some((s) => !s.festival && Math.abs(s.day - day) < CLUB.crowding.days);
  const plans = () => {
    const bill = acts.map((p) => p.id);
    const r = festival ? sim.dispatch('planFestival', { day, acts: bill, ticket, promo, stage }) : sim.dispatch('planShow', { day, acts: bill, ticket, promo });
    if (run(r)) onBack();
  };
  return (
    <Page backTo={backTo} onBack={onBack}>
      <section>
        <p class="detail-title">{festival ? FESTIVAL.name : 'Plan a show'}</p>
        <h3 class="app-heading tf-gap">When?</h3>
        <Choices label="Date" class="tf-dates" value={day} onPick={setDay} options={days.map((d) => ({ id: d, name: dayLabel(d), sub: festival ? `${d - todayOf(sim)} days` : weekday(d) }))} />
        {close && <p class="app-empty sh-block">Close to another show. Fewer people come out twice in a week.</p>}
      </section>
      <section>
        <h3 class="app-heading">Who plays? <span class="count">{festival ? `${acts.length} of ${max}` : ''}</span></h3>
        {acts.length > 0 && (
          <ul class="rows">
            {acts.map((p, i) => {
              const fee = Math.round(club.fee(p, festival) * (i === 0 ? 1 : CLUB.supportFee));
              return (
                <li key={p.id} class="row">
                  <Face person={p} size={32} />
                  <span class="row-main"><span class="row-title">{p.name}</span><Facts class="row-sub" items={[i === 0 ? 'Headliner' : 'Support', money(fee)]} /></span>
                  <button class="order quiet" aria-label={`Remove ${p.name}`} onClick={() => setIds(ids.filter((x) => x !== p.id))}>Remove</button>
                </li>
              );
            })}
          </ul>
        )}
        {acts.length < max && <button class={`order ${acts.length === 0 ? 'sh-go' : 'quiet tf-gap'}`} onClick={() => setPicking(true)}>{acts.length === 0 ? 'Pick the headliner' : festival ? 'Add an artist' : 'Add a support act'}</button>}
        {acts.length === 0 && <p class="app-empty">The biggest name goes last. {festival ? `You need ${max} artists.` : 'Support acts are optional and bring some people of their own.'}</p>}
      </section>
      {festival && (
        <section>
          <h3 class="app-heading">Stage</h3>
          <div role="radiogroup" aria-label="Stage">
            {FESTIVAL.stages.map((s, i) => (
              <button key={s.name} role="radio" aria-checked={i === stage} class="row row-button tf-pick" onClick={() => setStage(i)}>
                <span class="pack-box">{i === stage && <Icon name="check" />}</span>
                <span class="row-main"><span class="row-title">{s.name}</span><span class="row-sub">{n(s.capacity)} people</span></span>
                <span class="row-amount">{money(s.price)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {acts.length > 0 && (
        <>
          <section>
            <h3 class="app-heading">Ticket</h3>
            <div class="rb-price">
              <span class="price-stepper">
                <button class="step" aria-label="Cheaper" disabled={at <= 0} onClick={() => setTicket(TICKETS[at - 1]!)}><Icon name="minus" /></button>
                <span class="price-value" aria-live="polite">{money(ticket)}</span>
                <button class="step" aria-label="More expensive" disabled={at >= TICKETS.length - 1} onClick={() => setTicket(TICKETS[at + 1]!)}><Icon name="plus" /></button>
              </span>
              <span class="rb-word">{word}</span>
            </div>
          </section>
          <section>
            <h3 class="app-heading">Promo</h3>
            <Choices label="Promo budget" class={festival ? 'sh-two' : 'sh-three'} value={promo} onPick={setPromo} options={(festival ? FESTIVAL.promos : CLUB.promos).map((x) => ({ id: x as number, name: x === 0 ? 'None' : money(x) }))} />
            <p class="app-empty">Posters, posts and radio. A bigger lineup is worth more promo.</p>
          </section>
          <section>
            <div class="tiles sh-tiles tf-two" role="group" aria-label="What to expect">
              <Tile label={`People, out of ${n(cap)}`} value={f.guests[0] === f.guests[1] ? n(f.guests[0]) : `${n(f.guests[0])} to ${n(f.guests[1])}`} />
              <Tile label="All costs" value={money(tidy(f.cost))} />
            </div>
            <p class="tf-result">Left for you <strong class={f.profit[1] < 0 ? 'sh-bad' : f.profit[0] > 0 ? 'sh-good' : ''}>{f.guests[0] === f.guests[1] ? signed(tidy(f.profit[0])) : `${signed(tidy(f.profit[0]))} to ${signed(tidy(f.profit[1]))}`}</strong></p>
            <button class="order sh-go" disabled={!!blocked} onClick={plans}>{festival ? 'Announce the festival' : `Announce for ${weekday(day)} ${dayLabel(day)}`}</button>
            {blocked ? <Problem text={blocked} /> : <p class="app-empty">Artists and promo are paid now, tickets and the bar after the show. {whole(empire(sim).cash)} in the account.</p>}
          </section>
        </>
      )}
    </Page>
  );
}

function Page({ backTo, onBack, children }: { backTo: string; onBack: () => void; children: preact.ComponentChildren }) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  return <div class="app" ref={top}>{children}</div>;
}

/** Everyone who would play for you, biggest draw first. */
function PickAct({ sim, festival, day, taken, onPick, onBack }: { sim: PageProps['sim']; festival: boolean; day: number; taken: number[]; onPick: (p: Person) => void; onBack: () => void }) {
  const all = sim.club.acts(festival, day).filter((a) => !taken.includes(a.person.id));
  const able = all.filter((a) => !a.no);
  const cash = empire(sim).cash;
  const no = all.length - able.length;
  return (
    <Page backTo="your plan" onBack={onBack}>
      <section>
        <p class="detail-title">Who plays?</p>
        <p class="app-empty">Fans are the people in town who might come for them.</p>
        {able.length === 0 ? <p class="app-empty sh-block">Nobody would play here on this date.</p> : (
          <ul class="ind-list">
            {able.slice(0, SHOWN).map(({ person: p, fee, draw }) => (
              <li key={p.id}>
                <button class="ind-row" disabled={fee > cash} onClick={() => onPick(p)}>
                  <Face person={p} />
                  <span class="ind-main">
                    <span class="ind-title">{p.name}</span>
                    <Facts class="ind-sub" items={[GENRES[p.genre].name, `About ${n(draw >= 100 ? Math.round(draw / 10) * 10 : Math.round(draw))} fans`]} />
                    {(sim.label.signed(p) || sim.mgmt.managerOf(p.id)) && <span class="ind-sub sh-new">{sim.label.signed(p) ? 'On your label' : 'You manage them'}</span>}
                  </span>
                  <span class="ind-end"><span>{money(fee)}</span></span>
                  <Icon name="right" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {no > 0 && <p class="app-empty">{count(no, 'other artist')} won't play here on this date. {festival ? '' : 'A better club and more buzz bring bigger names.'}</p>}
      </section>
    </Page>
  );
}
