import type { Simulation } from '../../../sim/Simulation';
import type { Person } from '../../../sim/industry';
import type { Tone } from '../../../content/relations';
import { BRANDS } from '../../../content/brands';
import { useSimEvents } from '../../hooks/useSim';
import { usePhoneBack } from '../back';
import { Face, useDetailScroll } from '../industry/bits';
import { attempt, LineChoices } from './bits';

/** Picking a fight on purpose. */
export function CallOut({ sim, person: p, onBack }: { sim: Simulation; person: Person; onBack: () => void }) {
  useSimEvents(sim, ['relationsChanged', 'hour']);
  usePhoneBack(p.name, onBack);
  const top = useDetailScroll();
  const blocked = sim.beef.callOutBlocker(p);
  const credit = sim.catalog.missingFrom(p.id);
  return (
    <div class="app beef-page" ref={top}>
      <section class="ind-hero">
        <Face person={p} size={48} />
        <h3 class="ind-name">Call out {p.name}</h3>
      </section>
      {blocked ? <p class="app-empty">{blocked}</p> : (
        <>
          <p class="beef-warning">
            {credit ? `Everyone will see that ${p.name} left your name off "${credit.title}". That usually gets it fixed. ` : 'Everyone will see it. A good fight brings followers, a bad one makes you look small. '}
            Either way, {p.name} won't forget it.
            {p.fame > sim.relations.standing() + 18 && ' They are a much bigger name, so they may just ignore you.'}
          </p>
          <section>
            <h3 class="app-heading">Post on {BRANDS.microblog}</h3>
            <LineChoices label="Your post" options={sim.beef.callOuts(p)} onPick={(tone) => {
              if (attempt(sim, sim.dispatch('callOut', { personId: p.id, tone: tone as Tone }))) onBack();
            }} />
          </section>
        </>
      )}
    </div>
  );
}
