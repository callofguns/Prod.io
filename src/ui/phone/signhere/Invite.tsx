import { useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import type { Person } from '../../../sim/industry';
import type { Run } from '../roomboss/parts';

/** Pick a time and ask someone to come to your studio. Shows what they said. */
export function Invite({ sim, run, person, renew = false }: { sim: Simulation; run: Run; person: Person; renew?: boolean }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [no, setNo] = useState<string | null>(null);
  const booking = sim.sessions.booking(person.id);
  if (booking?.meeting) {
    return (
      <div class="sh-card">
        <p class="sh-card-title">{sim.relations.when(booking.at)}</p>
        <p class="app-empty">{person.name} comes to {sim.state.business.name}. Be there and talk to them.</p>
        <button class="link-button sh-cancel" onClick={() => run(sim.dispatch('cancelSession', { bookingId: booking.id }))}>Cancel the meeting</button>
      </div>
    );
  }
  const blocked = sim.scouting.inviteBlocker(person);
  if (no !== null) {
    return (
      <div class="sh-card sh-card-bad" role="status">
        <p class="sh-card-title">{person.name} said no</p>
        <p class="sh-quote">{no}</p>
        {blocked && <p class="app-empty">{blocked}</p>}
      </div>
    );
  }
  if (blocked) return <p class="app-empty">{blocked}</p>;
  const slots = sim.scouting.slots(person);
  if (slots.length === 0) return <p class="app-empty">You have no free time in the next days.</p>;
  const at = picked !== null && slots.includes(picked) ? picked : slots[0]!;
  const ask = () => {
    if (!run(sim.dispatch('inviteArtist', { personId: person.id, at }))) return;
    if (!sim.sessions.booking(person.id)) setNo(sim.relations.find(person.id)?.chat.filter((l) => !l.you).at(-1)?.text ?? 'Not right now.');
  };
  return (
    <>
      <div class="sh-slots" role="radiogroup" aria-label="When">
        {slots.map((s) => {
          const [day, time] = sim.relations.when(s).split(' at ');
          return (
            <button key={s} role="radio" aria-checked={s === at} class="deal-option" onClick={() => setPicked(s)}>
              <span class="deal-cash">{time}</span><span class="deal-share">{day}</span>
            </button>
          );
        })}
      </div>
      <button class="order sh-go" onClick={ask}>{renew ? 'Ask them to come and talk' : 'Invite to your studio'}</button>
    </>
  );
}
