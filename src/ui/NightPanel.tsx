import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../app/Session';
import { FESTIVAL, NIGHT_MOMENTS, nightWord, RIG, type NightMoment, type NightOption, type RigSlot } from '../content/empire';
import { SKILLS } from '../content/skills';
import { formatMoney, type Cents } from '../sim/core/money';
import { formatClock, toCalendar } from '../sim/core/time';
import type { LiveNight, Show, ShowReport } from '../sim/empire';
import { useSimEvents } from './hooks/useSim';
import { Lcd } from './components/Lcd';
import { Facts } from './components/Facts';
import { Icon } from './components/Icon';
import { Face } from './phone/industry/bits';

const money = (c: Cents) => formatMoney(Math.round(c / 100) * 100).replace('.00', '').replace('-', '−');
const n = (v: number) => v.toLocaleString('en-US');
const momentById = (id: string) => NIGHT_MOMENTS.find((m) => m.id === id)!;

interface Props {
  session: Session;
  onClose: () => void;
}

/** A show night in your club, or your festival: a few calls to make, then the money. */
export function NightPanel({ session, onClose }: Props) {
  const { sim, bridge } = session;
  useSimEvents(sim, ['empireChanged', 'minute', 'cashChanged']);
  const now = sim.club.live();
  const live = now?.live ?? null;
  /** Moments whose outcome you've read. A reopened night starts at the next open moment. */
  const [read, setRead] = useState(() => live?.results.length ?? 0);
  const [report, setReport] = useState<ShowReport | null>(null);
  // Remember the show: once it's over, nothing is on anymore.
  const shown = useRef<Show | null>(null);
  shown.current = now?.show ?? shown.current ?? sim.club.tonight();
  const show = shown.current;
  const setup = !live && !report;

  useEffect(() => {
    if (setup && sim.club.nightBlocker()) onClose();
  });
  useEffect(() => {
    if (!setup) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setup]);
  if (!show) return null;

  const { club } = sim.state.empire;
  const artist = show.acts[0]!.name;
  const place = show.festival ? FESTIVAL.name : club.name;
  const person = sim.industry.person(show.acts[0]!.personId);
  const send = (result: { ok: true } | { ok: false; error: string }) => {
    if (!result.ok) bridge.toast(result.error, 'bad');
    return result.ok;
  };
  const finish = () => {
    if (send(sim.dispatch('endNight', {}))) setReport(club.reports.at(-1)!);
  };

  let body;
  if (report) body = <Report key="report" report={report} place={place} onDone={onClose} />;
  else if (!live) body = <Before key="before" show={show} capacity={sim.club.capacity(show)} onClose={onClose} onStart={() => send(sim.dispatch('startNight', {})) && setRead(0)} />;
  else if (read < live.results.length) body = <Outcome key={`out-${read}`} live={live} at={read} artist={artist} onNext={() => (read + 1 >= live.moments.length ? finish() : setRead(read + 1))} />;
  // Closed the game right after the last moment.
  else if (!sim.club.moment()) body = <div class="menu-actions sess-foot"><span /><NextButton label="Count the money" onClick={finish} /></div>;
  else body = <Moment key={`moment-${read}`} session={session} moment={sim.club.moment()!} artist={artist} onPick={(optionId) => send(sim.dispatch('playNight', { optionId }))} />;

  return (
    <section class={`menu sess night chassis screws interactive ${setup ? 'sess-setup' : ''}`} role="dialog" aria-modal="true" aria-labelledby="night-title">
      <header class="sess-head">
        {person && <Face person={person} size={56} />}
        <div class="sess-who">
          <h2 id="night-title" class="menu-title">{artist}</h2>
          <Facts class="sess-facts" items={[place, show.acts.length > 1 && (show.festival ? `and ${show.acts.length - 1} more` : `with ${show.acts.slice(1).map((a) => a.name).join(' and ')}`)]} />
        </div>
        <Lcd text={formatClock(toCalendar(sim.state.clock.totalMinutes))} label="Time" class="sess-clock" />
      </header>
      {live && <Steps live={live} read={read} />}
      {body}
    </section>
  );
}

/** Where you are in the night, and how each part went. */
function Steps({ live, read }: { live: LiveNight; read: number }) {
  return (
    <ol class="sess-steps">
      {live.moments.map((id, i) => {
        const done = i <= read ? live.results[i] : undefined;
        return (
          <li key={id} class={`sess-step ${i === read ? 'now' : ''}`} aria-current={i === read ? 'step' : undefined}>
            {done && <span class={done.ok ? 'sess-up' : 'sess-down'}><Icon name={done.ok ? 'up' : 'down'} /></span>}
            <span>{i <= read ? momentById(id).title : 'Later'}</span>
            {done && <span class="visually-hidden">{done.ok ? ' went well' : ' went badly'}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function Before({ show, capacity, onClose, onStart }: { show: Show; capacity: number; onClose: () => void; onStart: () => void }) {
  const sold = Math.min(capacity, show.demand);
  const full = sold / capacity;
  return (
    <>
      <div class="sess-body">
        <p class="sess-scene">{full >= 0.95 ? 'Sold out. People are asking for tickets outside.' : full >= 0.6 ? 'The room fills up. You can feel the floor moving a little.' : full >= 0.3 ? 'There is space to dance. That can still be a good night.' : 'It is quiet. The people who came will remember it, one way or another.'}</p>
        <div class="sess-offer">
          <p class="sess-offer-line">Tickets sold<strong>{n(sold)} of {n(capacity)}</strong></p>
          <Facts class="sess-offer-note" items={[`${money(show.ticket)} each`, `${money(sold * show.ticket)} at the door`]} />
        </div>
      </div>
      <div class="menu-actions sess-foot">
        <button class="key wide light" onClick={onClose}>Not yet <span class="cap key-only">Esc</span></button>
        <p class="menu-note sess-foot-note">A few things will come up. The better you handle them, the more people drink and talk about it.</p>
        <button class="key wide" onClick={onStart}>Open the doors</button>
      </div>
    </>
  );
}

const RIG_IDS = Object.keys(RIG) as RigSlot[];
const leansOn = (o: NightOption): string | null => {
  if (!o.leans) return null;
  if ((RIG_IDS as string[]).includes(o.leans)) return RIG[o.leans as RigSlot].name;
  return SKILLS.find((s) => s.id === o.leans)?.name ?? null;
};

function Moment({ session, moment: m, artist, onPick }: { session: Session; moment: NightMoment; artist: string; onPick: (optionId: string) => void }) {
  const { sim } = session;
  const { cash, name } = sim.state.empire;
  const fill = (t: string) => t.replaceAll('{artist}', artist);
  const open = (o: NightOption) => (o.cost ?? 0) <= cash;
  const pick = useRef<(i: number) => void>(() => {});
  pick.current = (i) => {
    const o = m.options[i];
    if (o && open(o)) onPick(o.id);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const i = Number(/^Digit([1-9])$/.exec(e.code)?.[1] ?? 0);
      if (!e.repeat && i > 0) pick.current(i - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div class="sess-body">
      <p class="sess-scene">{fill(m.text)}</p>
      <div class="sess-choices">
        {m.options.map((o, i) => {
          const odds = sim.club.odds(o);
          const leans = leansOn(o);
          return (
            <button key={o.id} class="sess-option sess-choice" disabled={!open(o)} title={open(o) ? undefined : `${name} can't pay for that.`} onClick={() => onPick(o.id)}>
              <span class="cap key-only">{i + 1}</span>
              <span class="sess-choice-text">{fill(o.label)}{leans && <span class="night-leans">Helps: {leans.toLowerCase()}</span>}</span>
              {o.cost && <span class="sess-skill">{money(o.cost)}</span>}
              <span class="sess-skill night-odds">{odds >= 1 ? 'Safe' : `${Math.round(odds * 100)}%`}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function NextButton({ label, onClick }: { label: string; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return <button ref={ref} class="key wide" onClick={onClick}>{label}</button>;
}

function Outcome({ live, at, artist, onNext }: { live: LiveNight; at: number; artist: string; onNext: () => void }) {
  const r = live.results[at]!;
  const option = momentById(r.momentId).options.find((o) => o.id === r.optionId)!;
  return (
    <>
      <div class="sess-body">
        <p class="sess-did">{option.label.replaceAll('{artist}', artist)}</p>
        <p class={`sess-scene sess-result ${r.ok ? 'good' : 'bad'}`} aria-live="polite"><Icon name={r.ok ? 'up' : 'down'} scale={3} /><span>{r.text}</span></p>
      </div>
      <div class="menu-actions sess-foot"><span /><NextButton label={at + 1 === live.moments.length ? 'Count the money' : 'Next'} onClick={onNext} /></div>
    </>
  );
}

function Report({ report: r, place, onDone }: { report: ShowReport; place: string; onDone: () => void }) {
  const lines: [string, string][] = [
    [`Tickets, ${n(r.guests)} of ${n(r.capacity)}`, money(r.tickets)], ['Bar', money(r.bar)],
    ...(r.merch > 0 ? [['Merch', money(r.merch)] as [string, string]] : []), ['Artists, promo and staff', money(-r.costs)],
  ];
  return (
    <>
      <div class="sess-body">
        <h3 class="sess-song">{nightWord(r.night)}</h3>
        <dl class="realty-bill night-bill">
          {lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          <div class="realty-total"><dt>{r.profit < 0 ? 'Loss' : 'Left for you'}</dt><dd>{money(r.profit)}</dd></div>
        </dl>
        <p class="menu-note">{r.guests / r.capacity >= 0.9 ? `Sold out. ` : ''}{r.night >= 0.62 ? `People will talk about ${place} for a while.` : r.night >= 0.35 ? 'Most of them would come again.' : `Next time in ${place} has to be better.`}</p>
      </div>
      <div class="menu-actions sess-foot"><span /><NextButton label="Done" onClick={onDone} /></div>
    </>
  );
}
