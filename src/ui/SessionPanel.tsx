import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Session } from '../app/Session';
import { settings as prefs } from '../app/settings';
import { BeatEngine } from '../audio/BeatEngine';
import { GENRES, defaultSettings, emptyPattern } from '../content/music';
import { gradeFor } from '../content/quality';
import { YOUR_LABEL } from '../content/label';
import { TRAIT_NAMES } from '../content/industry';
import { LEVEL_NAMES } from '../content/relations';
import { ROOMS, SESSION, STAGES, type RoomId } from '../content/sessions';
import { SKILLS } from '../content/skills';
import { BRANDS } from '../content/brands';
import { formatMoney } from '../sim/core/money';
import type { Beat } from '../sim/core/state';
import { MINUTES_PER_DAY, formatClock, toCalendar } from '../sim/core/time';
import type { Person } from '../sim/industry';
import { fillIn, type Collab, type LiveSession, type SongDeal } from '../sim/relations';
import { momentById } from '../sim/systems/SessionSystem';
import { useSimEvents } from './hooks/useSim';
import { Lcd } from './components/Lcd';
import { Facts } from './components/Facts';
import { Icon } from './components/Icon';
import { Face } from './phone/industry/bits';

const ROLES = { rapper: 'rapper', singer: 'singer', producer: 'producer' } as const;
const pct = (share: number) => `${Math.round(share * 1000) / 10}%`;
const deal = (d: SongDeal) => (d.advance > 0 ? `${formatMoney(d.advance)} now and ${pct(d.share)}` : pct(d.share));

interface Props {
  session: Session;
  /** Leave before anything started. */
  onClose: () => void;
  /** The song is done: back to the game with the clock running. */
  onDone: () => void;
}

/** A studio session from start to finish: pick a beat, handle a few moments, then split the song. */
export function SessionPanel({ session, onClose, onDone }: Props) {
  const { sim, bridge } = session;
  useSimEvents(sim, ['sessionsChanged', 'minute', 'cashChanged']);
  const live = sim.state.relations.live;
  /** Moments whose outcome you've read. A reopened session starts at the next open moment. */
  const [read, setRead] = useState(() => live?.results.length ?? 0);
  const [made, setMade] = useState<{ song: Collab; advance: number; good: boolean } | null>(null);
  // Remember who it is: once the song is wrapped up, nobody is waiting anymore.
  const guest = useRef<Person | null>(null);
  guest.current = sim.sessions.guest() ?? guest.current;
  const p = guest.current;
  const setup = !live && !made;

  useEffect(() => {
    if (setup && !sim.sessions.here()) onClose();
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

  if (!p) return null;

  const send = (result: { ok: true } | { ok: false; error: string }) => {
    if (!result.ok) bridge.toast(result.error, 'bad');
    return result.ok;
  };
  const wrapUp = () => {
    if (!live?.song) return;
    const advance = live.song.offer.advance;
    const good = live.points >= 0;
    if (send(sim.dispatch('settleSplit', { ask: 'accept' }))) setMade({ song: sim.state.relations.collabs.at(-1)!, advance, good });
  };

  let body;
  if (made) body = <Done key="done" made={made} artist={p.name} label={sim.industry.labelName(p)} onDone={onDone} />;
  else if (!live) {
    body = <Setup key="setup" session={session} person={p} onClose={onClose}
      onStart={(beatId, room) => send(sim.dispatch('startSession', { beatId, room })) && setRead(0)} />;
  } else if (read < live.results.length) body = <Outcome key={`out-${read}`} live={live} at={read} artist={p.name} onNext={() => setRead(read + 1)} />;
  else if (!live.song) body = <InTheMoment key={`moment-${read}`} session={session} artist={p.name} onPick={(optionId) => send(sim.dispatch('playMoment', { optionId }))} />;
  else body = <Split key="split" session={session} live={live} person={p} onAccept={wrapUp} onAsk={(ask) => send(sim.dispatch('settleSplit', { ask }))} />;

  return (
    <section class={`menu sess chassis screws interactive ${setup ? 'sess-setup' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sess-title">
      <header class="sess-head">
        <Face person={p} size={56} />
        <div class="sess-who">
          <h2 id="sess-title" class="menu-title">{p.name}</h2>
          <Facts class="sess-facts" items={[
            `${GENRES[p.genre].name} ${ROLES[p.role]}`, TRAIT_NAMES[p.trait], LEVEL_NAMES[sim.relations.level(p.id)], p.label && sim.industry.labelName(p),
          ]} />
        </div>
        <Lcd text={formatClock(toCalendar(sim.state.clock.totalMinutes))} label="Time" class="sess-clock" />
      </header>
      {live && <Steps live={live} read={read} />}
      {body}
    </section>
  );
}

/** Where you are in the session, and how each part went. */
function Steps({ live, read }: { live: LiveSession; read: number }) {
  const names = [...live.moments.map((_, i) => STAGES[i]!.name), 'The split'];
  return (
    <ol class={`sess-steps ${read === live.moments.length ? 'at-split' : ''}`}>
      {names.map((name, i) => {
        const done = live.results[i];
        const known = done && (i < read || i === read);
        const now = i === read;
        return (
          <li key={name} class={`sess-step ${now ? 'now' : ''}`} aria-current={now ? 'step' : undefined}>
            {known && <span class={done.good ? 'sess-up' : 'sess-down'}><Icon name={done.good ? 'up' : 'down'} /></span>}
            <span>{name}</span>
            {known && <span class="visually-hidden">{done.good ? ' went well' : ' went badly'}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** One beat at a time, started and stopped from the list. */
function usePreview() {
  const [playing, setPlaying] = useState<number | null>(null);
  const engine = useMemo(() => new BeatEngine(defaultSettings(), emptyPattern()), []);
  useEffect(() => {
    engine.setVolume(prefs.get().volume);
    return () => engine.dispose();
  }, [engine]);
  const toggle = (beat: Beat) => {
    engine.stop();
    if (playing === beat.id) {
      setPlaying(null);
      return;
    }
    engine.update(beat.settings, beat.pattern);
    engine.play();
    setPlaying(beat.id);
  };
  return { playing, toggle };
}

// ---------- Before ----------

function Setup({ session, person: p, onClose, onStart }: {
  session: Session; person: Person; onClose: () => void; onStart: (beatId: number, room: RoomId) => void;
}) {
  const { sim } = session;
  const place = sim.sessions.here()?.place ?? 'home';
  const rooms = sim.sessions.rooms(place);
  const beats = [...sim.sessions.beats()].sort((a, b) =>
    Number(b.settings.genre === p.genre) - Number(a.settings.genre === p.genre) || b.quality.score - a.quality.score);
  const [room, setRoom] = useState<RoomId>(rooms[0]!);
  const [beatId, setBeatId] = useState<number | null>(beats[0]?.id ?? null);
  const { playing, toggle } = usePreview();
  const price = sim.sessions.roomPrice(room);
  const blocked = sim.sessions.startBlocker() ?? (sim.state.player.cash < price ? `You can't afford ${ROOMS[room].name}.` : null);
  const genre = GENRES[p.genre].name;

  return (
    <>
      <div class="sess-body">
        {place === 'studio' && (
          <section class="sess-part">
            <h3 class="sess-heading">Room</h3>
            <div class="sess-rooms" role="radiogroup" aria-label="Room">
              {rooms.map((id) => (
                <button key={id} class="sess-option" role="radio" aria-checked={room === id} onClick={() => setRoom(id)}>
                  <span class="sess-option-name">{ROOMS[id].name}</span>
                  <span class="sess-option-price">{formatMoney(sim.sessions.roomPrice(id))}</span>
                  <span class="sess-option-sub">{ROOMS[id].detail}</span>
                </button>
              ))}
            </div>
          </section>
        )}
        <section class="sess-part">
          <div class="sess-heading-row">
            <h3 class="sess-heading">Beat</h3>
            <p class="menu-note">{p.name} makes {genre}. Any other genre costs some quality.</p>
          </div>
          <div class="sess-beats" role="radiogroup" aria-label="Beat">
            {beats.map((b) => {
              const fits = b.settings.genre === p.genre;
              return (
                <div key={b.id} class="sess-beat">
                  <button class="key sess-play" aria-pressed={playing === b.id} aria-label={playing === b.id ? `Stop ${b.title}` : `Play ${b.title}`} onClick={() => toggle(b)}>
                    <Icon name={playing === b.id ? 'stop' : 'play'} />
                  </button>
                  <button class="sess-option" role="radio" aria-checked={beatId === b.id} onClick={() => setBeatId(b.id)}>
                    <span class="sess-option-name">{b.title}</span>
                    <span class="sess-option-price">{b.quality.grade} {b.quality.score}</span>
                    <Facts class="sess-option-sub" items={[GENRES[b.settings.genre].name, `${b.settings.bpm} BPM`, fits && 'Their genre']} />
                  </button>
                </div>
              );
            })}
            {beats.length === 0 && <p class="menu-note">Every beat you made is sold or already on a song. Make a new one first.</p>}
          </div>
        </section>
      </div>
      <div class="menu-actions sess-foot">
        <button class="key wide light" onClick={onClose}>Not yet <span class="cap key-only">Esc</span></button>
        <p class="menu-note sess-foot-note">{blocked ?? `${place === 'own' ? 'Free in your own studio. ' : ''}About ${SESSION.hours} hours. The beat you pick comes off ${BRANDS.beatStore}.`}</p>
        <button class="key wide" disabled={!!blocked || beatId === null} onClick={() => onStart(beatId!, room)}>
          {price > 0 ? `Start for ${formatMoney(price)}` : 'Start'}
        </button>
      </div>
    </>
  );
}

// ---------- In the room ----------

/** Number keys pick from a list of buttons. */
function useNumberKeys(count: number, pick: (i: number) => void) {
  const run = useRef(pick);
  run.current = pick;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(/^Digit([1-9])$/.exec(e.code)?.[1] ?? 0);
      if (!e.repeat && n > 0 && n <= count) run.current(n - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count]);
}

function InTheMoment({ session, artist, onPick }: { session: Session; artist: string; onPick: (optionId: string) => void }) {
  const { sim } = session;
  const m = sim.sessions.moment();
  useNumberKeys(m?.options.length ?? 0, (i) => onPick(m!.options[i]!.id));
  if (!m) return null;
  return (
    <div class="sess-body">
      <p class="sess-scene">{fillIn(m.text, { artist })}</p>
      <div class="sess-choices">
        {m.options.map((o, i) => {
          const skill = o.skill && SKILLS.find((s) => s.id === o.skill)!;
          return (
            <button key={o.id} class="sess-option sess-choice" onClick={() => onPick(o.id)}>
              <span class="cap key-only">{i + 1}</span>
              <span class="sess-choice-text">{o.text}</span>
              {skill && <span class="sess-skill">{skill.short} {Math.floor(sim.state.player.skills[skill.id])}</span>}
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

function Outcome({ live, at, artist, onNext }: { live: LiveSession; at: number; artist: string; onNext: () => void }) {
  const r = live.results[at]!;
  const m = momentById(r.momentId);
  const o = m.options.find((x) => x.id === r.optionId)!;
  const last = at === live.moments.length - 1;
  return (
    <>
      <div class="sess-body" aria-live="polite">
        <p class="sess-did">{o.text}</p>
        <p class={`sess-scene sess-result ${r.good ? 'good' : 'bad'}`}>
          <Icon name={r.good ? 'up' : 'down'} scale={3} />
          <span>{fillIn(r.good ? o.good : o.bad, { artist })}</span>
        </p>
      </div>
      <div class="menu-actions sess-foot">
        <span />
        <NextButton label={last ? 'Hear the song' : 'Continue'} onClick={onNext} />
      </div>
    </>
  );
}

// ---------- The song ----------

function Split({ session, live, person: p, onAccept, onAsk }: {
  session: Session; live: LiveSession; person: Person; onAccept: () => void; onAsk: (ask: 'more' | 'less') => void;
}) {
  const { sim } = session;
  const { playing, toggle } = usePreview();
  const song = live.song!;
  const { offer, answered } = song;
  const beat = sim.beathub.beat(live.beatId);
  const grade = gradeFor(song.quality);
  const signed = offer.advance > 0;
  const mine = p.label === YOUR_LABEL;
  const label = sim.industry.labelName(p);
  const more = sim.sessions.askFor(offer, 'more');
  const less = sim.sessions.askFor(offer, 'less');
  const canGive = less.share > 0;
  const line = answered === 'more' ? `"Fine. You earned it." ${p.name} says yes.`
    : answered === 'refused' ? `"No. That's my offer." ${p.name} did not like that.`
      : answered === 'less' ? `"For real? I won't forget that." ${p.name} is happy.`
        : mine ? `Your label owns the song. This is your own cut for the beat, on top of what ${label} makes.` : signed ? `${label} pays you once, and you keep a small share of what the song earns.` : 'Your share of everything the song earns.';

  return (
    <>
      <div class="sess-body">
        <div class="report-head sess-result-head">
          <div class="sess-made">
            <h3 class="sess-song">{song.title}</h3>
            {beat && (
              <button class="key wide light sess-listen" aria-pressed={playing === beat.id} onClick={() => toggle(beat)}>
                <Icon name={playing === beat.id ? 'stop' : 'play'} /> {beat.title}
              </button>
            )}
          </div>
          <div class="report-score">
            <Lcd text={String(song.quality).padStart(2, '0')} class="report-lcd" label={`Score ${song.quality} out of 100`} />
            <span class={`grade grade-${grade.grade}`} aria-label={`Grade ${grade.grade}, ${grade.label}`}><strong>{grade.grade}</strong><span>{grade.label}</span></span>
          </div>
        </div>
        <div class="sess-offer" aria-live="polite">
          <p class="sess-offer-line">{mine ? 'Your share as the producer' : answered ? 'Your deal' : `${p.name} offers`}<strong>{deal(offer)}</strong></p>
          <p class="sess-offer-note">{line}</p>
        </div>
        {!answered && !mine && (
          <div class="sess-asks">
            <button class="sess-option" onClick={() => onAsk('more')}>
              <span class="sess-option-name">Ask for more</span>
              <span class="sess-option-price">{deal(more)}</span>
              <span class="sess-option-sub">{Math.round(sim.sessions.moreOdds(p) * 100)}% likely. A no costs some goodwill.</span>
            </button>
            <button class="sess-option" disabled={!canGive} onClick={() => onAsk('less')}>
              <span class="sess-option-name">Give them more</span>
              <span class="sess-option-price">{deal(less)}</span>
              <span class="sess-option-sub">They will like you better for it.</span>
            </button>
          </div>
        )}
      </div>
      <div class="menu-actions sess-foot">
        <span />
        <NextButton key={answered ?? 'open'} label={mine ? 'Keep the song' : answered ? 'Shake on it' : 'Accept'} onClick={onAccept} />
      </div>
    </>
  );
}

function Done({ made, artist, label, onDone }: { made: { song: Collab; advance: number; good: boolean }; artist: string; label: string; onDone: () => void }) {
  const { song, advance, good } = made;
  const mine = song.label === YOUR_LABEL;
  const out = song.day === null ? null : toCalendar((song.day - 1) * MINUTES_PER_DAY);
  return (
    <>
      <div class="sess-body">
        <h3 class="sess-song">"{song.title}" is done</h3>
        <p class="sess-scene">{!good ? `${artist} leaves without saying much.` : song.quality >= 55 ? `${artist} plays it three more times on the way out.` : `${artist} had a good time, even if the song still sounds rough.`}</p>
        <div class="sess-offer">
          {mine ? (
            <>
              <p class="sess-offer-line">Belongs to<strong>{label}</strong></p>
              <p class="sess-offer-note">Plan the release under Songs in {BRANDS.labelApp}. Your {pct(song.share)} as the producer comes in through {BRANDS.royalties}.</p>
            </>
          ) : song.label && out ? (
            <>
              <p class="sess-offer-line">Out on Friday<strong>{out.month} {out.date}</strong></p>
              <p class="sess-offer-note">{label} releases it. {formatMoney(advance)} is in your account, and your {pct(song.share)} comes in through {BRANDS.royalties}.</p>
            </>
          ) : (
            <>
              <p class="sess-offer-line">Your share<strong>{pct(song.share)}</strong></p>
              <p class="sess-offer-note">Now put it out: open {BRANDS.royalties} on your phone and go to Releases.</p>
            </>
          )}
        </div>
      </div>
      <div class="menu-actions sess-foot">
        <span />
        <NextButton label="Done" onClick={onDone} />
      </div>
    </>
  );
}
