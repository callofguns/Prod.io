import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../app/Session';
import { GENRES } from '../content/music';
import { TRAIT_NAMES } from '../content/industry';
import { LABEL_DEAL_IDS, LABEL_DEALS, SIGNING, type LabelDealId } from '../content/label';
import { formatMoney, type Cents } from '../sim/core/money';
import { formatClock, toCalendar } from '../sim/core/time';
import { short, type Person } from '../sim/industry';
import type { DealTerms } from '../sim/label';
import { useSimEvents } from './hooks/useSim';
import { Lcd } from './components/Lcd';
import { Facts } from './components/Facts';
import { Face } from './phone/industry/bits';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const money = (c: Cents) => formatMoney(c).replace('.00', '');
const years = (weeks: number) => (weeks === 52 ? '1 year' : weeks === 78 ? '1.5 years' : `${weeks / 52} years`);
/** What you think they'd say, without giving it away completely. */
const guess = (interest: number) => (interest >= 62 ? 'They would like this' : interest >= 43 ? 'Hard to say' : 'Not their thing');

interface Props {
  session: Session;
  onClose: () => void;
}

/** An artist at your table: pick one of three deals, push once if you dare, and sign. */
export function MeetingPanel({ session, onClose }: Props) {
  const { sim, bridge } = session;
  useSimEvents(sim, ['labelChanged', 'relationsChanged', 'cashChanged', 'minute']);
  const [choice, setPicked] = useState<LabelDealId>('classic');
  const [end, setEnd] = useState<{ signed: DealTerms | null; renewed: boolean } | null>(null);
  const table = sim.scouting.table();
  const refused = table?.meeting.refused ?? [];
  const picked = refused.includes(choice) ? LABEL_DEAL_IDS.find((k) => !refused.includes(k))! : choice;
  const who = useRef<Person | null>(null);
  who.current = table?.person ?? who.current;
  const p = who.current;

  useEffect(() => {
    if (!table && !end) onClose();
  });
  if (!p) return null;

  const send = (result: { ok: true } | { ok: false; error: string }) => {
    if (!result.ok) bridge.toast(result.error, 'bad');
    return result.ok;
  };
  /** Whatever you do, they may get up and leave. */
  const act = (run: () => { ok: true } | { ok: false; error: string }) => {
    if (send(run()) && !sim.state.label.meeting) setEnd({ signed: null, renewed: false });
  };

  let body;
  if (end || !table) body = <After person={p} end={end ?? { signed: null, renewed: false }} label={sim.state.label.name} onDone={onClose} />;
  else {
    const { meeting: m } = table;
    const offer = m.offer;
    const cash = sim.state.label.cash;
    const missing = offer ? offer.advance - cash : 0;
    const sign = () => {
      const renewed = m.contractId !== null;
      // The label is short: the rest comes from your own account.
      if (missing > 0 && !send(sim.dispatch('moveLabelMoney', { amount: missing }))) return;
      if (send(sim.dispatch('signDeal', {}))) setEnd({ signed: offer, renewed });
    };
    body = (
      <>
        <div class="sess-body">
          <p class="meet-said" aria-live="polite">"{m.said}"</p>
          {!offer && (
            <div class="meet-deals" role="radiogroup" aria-label="Your offer">
              {LABEL_DEAL_IDS.map((kind) => {
                const t = sim.scouting.terms(p, kind);
                const no = m.refused.includes(kind);
                return (
                  <button key={kind} class="sess-option meet-deal" role="radio" aria-checked={picked === kind} disabled={no} onClick={() => setPicked(kind)}>
                    <span class="sess-option-name">{LABEL_DEALS[kind].name}</span>
                    <span class="meet-guess">{no ? 'They said no' : guess(sim.scouting.interest(p, kind))}</span>
                    <span class="meet-terms">
                      <span><b>{money(t.advance)}</b> advance, <b>{years(t.weeks)}</b></span>
                      <span><b>{pct(t.royalty)}</b> of songs for them</span>
                      {t.shows > 0 ? <span><b>{pct(t.shows)}</b> of shows for you</span> : <span class="meet-keep">They keep their shows</span>}
                    </span>
                    <span class="sess-option-sub">{LABEL_DEALS[kind].what}</span>
                  </button>
                );
              })}
            </div>
          )}
          {offer && (
            <>
              <div class="sess-offer">
                <p class="sess-offer-line">{LABEL_DEALS[offer.kind].name}<strong>{money(offer.advance)}</strong></p>
                <Facts class="sess-offer-note" items={[
                  `${pct(offer.royalty)} of what songs earn goes to ${p.name}`, offer.shows > 0 && `${pct(offer.shows)} of shows and merch goes to you`, years(offer.weeks),
                ]} />
                <p class="sess-offer-note">{offer.kind === 'split' ? 'The advance and all costs come back to you first. Then you share.' : `${p.name} pays the advance back out of their share before they get more.`}</p>
              </div>
              {!m.pushed && (
                <div class="sess-asks">
                  {(['advance', 'share'] as const).map((what) => {
                    const t = sim.scouting.pushed(offer, what);
                    return (
                      <button key={what} class="sess-option" onClick={() => act(() => sim.dispatch('pushDeal', { what }))}>
                        <span class="sess-option-name">{what === 'advance' ? 'Smaller advance' : 'Smaller share'}</span>
                        <span class="sess-option-price">{what === 'advance' ? money(t.advance) : pct(t.royalty)}</span>
                        <span class="sess-option-sub">{Math.round(sim.scouting.pushOdds(m.interest) * 100)}% likely. {m.interest < SIGNING.sign + SIGNING.push.cost / 2 ? 'A no could end the meeting.' : 'You only get one try.'}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
        <div class="menu-actions sess-foot">
          <button class="key wide light" onClick={() => act(() => sim.dispatch('leaveMeeting', {}))}>End the meeting</button>
          {offer
            ? <button class="key wide" disabled={missing > sim.state.player.cash} onClick={sign}>{missing > 0 ? `Add ${formatMoney(missing)} and sign` : `Sign ${p.name}`}</button>
            : <button class="key wide" onClick={() => act(() => sim.dispatch('offerDeal', { kind: picked }))}>Offer this deal</button>}
        </div>
      </>
    );
  }

  return (
    <section class="menu sess meet chassis screws interactive" role="dialog" aria-modal="true" aria-labelledby="meet-title">
      <header class="sess-head">
        <Face person={p} size={56} />
        <div class="sess-who">
          <h2 id="meet-title" class="menu-title">{p.name}</h2>
          <Facts class="sess-facts" items={[GENRES[p.genre].name, TRAIT_NAMES[p.trait], `${short(sim.industry.listeners(p))} listeners a month`]} />
        </div>
        <Lcd text={formatClock(toCalendar(sim.state.clock.totalMinutes))} label="Time" class="sess-clock" />
      </header>
      {body}
    </section>
  );
}

function After({ person: p, end, label, onDone }: { person: Person; end: { signed: DealTerms | null; renewed: boolean }; label: string; onDone: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  const { signed, renewed } = end;
  return (
    <>
      <div class="sess-body">
        <h3 class="sess-song">{signed ? (renewed ? `${p.name} stays` : `${p.name} is on ${label}`) : 'No deal'}</h3>
        <p class="sess-scene">{signed
          ? renewed ? 'You shake hands. The next songs are already half written.' : 'They sign, take a photo of the contract and call their mom.'
          : `${p.name} picks up their jacket and heads for the door. You can try again in a while.`}</p>
        {signed && (
          <div class="sess-offer">
            <p class="sess-offer-line">Advance paid<strong>{money(signed.advance)}</strong></p>
            <p class="sess-offer-note">{p.name} starts writing right away. Finished songs show up under Songs in your label app, or invite them to a session and make one together.</p>
          </div>
        )}
      </div>
      <div class="menu-actions sess-foot">
        <span />
        <button ref={ref} class="key wide" onClick={onDone}>Done</button>
      </div>
    </>
  );
}
