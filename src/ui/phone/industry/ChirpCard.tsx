import type { Simulation } from '../../../sim/Simulation';
import { handleOf, PLAYER_ID, short, type Chirp } from '../../../sim/industry';
import { OUTLETS } from '../../../content/industry';
import { ago } from '../format';
import { Face, PlayerFace } from './bits';
import { Icon } from '../../components/Icon';

const OUTLET_LIST = Object.values(OUTLETS);

/** One post. Tapping a person's post opens their page (when `onOpen` is given). */
export function ChirpCard({ sim, chirp, onOpen }: { sim: Simulation; chirp: Chirp; onOpen?: (id: number) => void }) {
  const person = chirp.by > 0 ? sim.industry.person(chirp.by) : undefined;
  const outlet = OUTLET_LIST.find((o) => o.id === chirp.by);
  const you = chirp.by === PLAYER_ID;
  const name = you ? sim.state.player.alias : person?.name ?? outlet?.name ?? 'Someone';
  const body = (
    <>
      {you ? <PlayerFace look={sim.state.player.look} size={34} /> : person ? <Face person={person} size={34} /> : <span class={`ind-face outlet ${outlet?.handle ?? ''}`} aria-hidden="true">{name.slice(0, 1)}</span>}
      <span class="chirp-body">
        <span class="chirp-who"><strong class={you ? 'bee-new' : ''}>{name}</strong> <span>@{outlet?.handle ?? handleOf(name)}</span> <span>{ago(chirp.minute, sim.state.clock.totalMinutes).replace(' ago', '')}</span></span>
        <span class="chirp-text">{chirp.text}</span>
        <span class="chirp-likes"><Icon name="heart" scale={2} /> {short(chirp.likes)}<span class="visually-hidden"> likes</span></span>
      </span>
    </>
  );
  return <li>{person && onOpen ? <button class="chirp-card" onClick={() => onOpen(person.id)}>{body}</button> : <div class="chirp-card">{body}</div>}</li>;
}
