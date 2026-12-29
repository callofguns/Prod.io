import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import type { Booking, Contact } from '../../../sim/relations';
import { BRANDS } from '../../../content/brands';
import { MINUTES_PER_HOUR } from '../../../sim/core/time';
import { Facts } from '../../components/Facts';
import { ago } from '../format';
import { Face } from '../industry/bits';
import { attempt } from './bits';

function Planned({ sim, booking }: { sim: Simulation; booking: Booking }) {
  const [asking, setAsking] = useState(false);
  const p = sim.industry.person(booking.artistId);
  const now = sim.state.clock.totalMinutes;
  if (!p) return null;
  const late = booking.at - now < 4 * MINUTES_PER_HOUR;
  return (
    <li class="row dm-planned">
      <Face person={p} />
      <span class="row-main">
        <span class="row-title">{p.name}</span>
        <Facts class="row-sub" items={[sim.relations.when(booking.at), `At ${sim.sessions.placeName(booking.place)}`]} />
        {asking && <span class="dm-warn">{late ? 'This is last minute. They will take it badly.' : 'They won\'t love it.'}</span>}
        {asking && (
          <span class="dm-confirm">
            <button class="link-button danger-link" onClick={() => attempt(sim, sim.dispatch('cancelSession', { bookingId: booking.id }))}>Cancel it</button>
            <button class="link-button" onClick={() => setAsking(false)}>Keep it</button>
          </span>
        )}
      </span>
      {!asking && <button class="link-button dm-cancel" aria-label={`Cancel the session with ${p.name}`} onClick={() => setAsking(true)}>Cancel</button>}
    </li>
  );
}

function ChatRow({ sim, contact: c, onOpen }: { sim: Simulation; contact: Contact; onOpen: (id: number) => void }) {
  const p = sim.industry.person(c.id);
  const last = c.chat.at(-1);
  if (!p || !last) return null;
  const state = c.ask ? 'Wants an answer' : c.coming && last.you ? 'Sent' : c.seen ? 'Seen' : null;
  return (
    <li>
      <button class={`row row-button ${c.unread > 0 ? 'unread' : ''}`} onClick={() => onOpen(c.id)}>
        <span class="unread-led" aria-hidden="true" />
        <Face person={p} />
        <span class="row-main dm-row-main">
          <span class="row-title">{p.name}{c.unread > 0 && <span class="visually-hidden"> (unread)</span>}</span>
          <span class="row-sub dm-preview">{last.you ? 'You: ' : ''}{last.text}</span>
        </span>
        <span class="dm-row-end">
          <span class="row-time">{ago(last.at, sim.state.clock.totalMinutes).replace(' ago', '')}</span>
          {state && <span class={`row-time ${c.ask ? 'dm-asks' : ''}`}>{state}</span>}
        </span>
      </button>
    </li>
  );
}

/** The DMs tab: sessions you planned, your chats, and people worth writing to. */
export function DmList({ sim, onOpen }: { sim: Simulation; onOpen: (id: number) => void }) {
  const { bookings } = sim.state.relations;
  const chats = sim.relations.chats();
  const others = sim.relations.suggestions();
  return (
    <>
      {bookings.length > 0 && (
        <section>
          <h3 class="app-heading">Planned sessions</h3>
          <ul class="rows">{bookings.map((b) => <Planned key={b.id} sim={sim} booking={b} />)}</ul>
        </section>
      )}
      <section>
        <h3 class="app-heading">Chats</h3>
        {chats.length === 0 ? <p class="app-empty">No chats yet.</p> : <ul class="rows">{chats.map((c) => <ChatRow key={c.id} sim={sim} contact={c} onOpen={onOpen} />)}</ul>}
      </section>
      <section>
        <h3 class="app-heading">People to write to</h3>
        {others.length > 0 && (
          <ul class="rows">
            {others.map((p) => {
              const bought = sim.industry.purchases(p.id);
              return (
                <li key={p.id}>
                  <button class="row row-button" onClick={() => onOpen(p.id)}>
                    <Face person={p} />
                    <span class="row-main">
                      <span class="row-title">{p.name}</span>
                      <span class="row-sub">{bought > 0 ? `Bought ${bought} beat${bought === 1 ? '' : 's'} from you` : 'You follow them'}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p class="app-empty">You can message anyone from their page on {BRANDS.streaming} or {BRANDS.microblog}.</p>
      </section>
    </>
  );
}
