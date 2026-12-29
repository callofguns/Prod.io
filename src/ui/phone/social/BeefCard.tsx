import type { Simulation } from '../../../sim/Simulation';
import { useSimEvents } from '../../hooks/useSim';
import { ChirpCard } from '../industry/ChirpCard';
import { attempt } from './bits';

/** Your beef, on top of Chirp: their last post and the ways you can answer. */
export function BeefCard({ sim, onOpen }: { sim: Simulation; onOpen: (id: number) => void }) {
  useSimEvents(sim, ['relationsChanged']);
  const b = sim.state.relations.beef;
  const p = sim.beef.rival();
  if (!b || !p) {
    return sim.state.relations.opinion <= -5 || sim.state.relations.opinion >= 5 ? <p class="ind-caption">{sim.beef.mood()}.</p> : null;
  }
  if (!sim.beef.yourTurn()) {
    // They haven't posted yet, so you don't know it's coming.
    if (b.round === 1 && !b.byYou) return null;
    return <p class="beef-wait"><strong>{p.name} hasn't answered yet.</strong> {sim.beef.mood()}.</p>;
  }
  const post = sim.industry.postsBy(p.id)[0];
  return (
    <section class="beef-card" aria-label={`Beef with ${p.name}`}>
      <h3 class="app-heading">Beef with {p.name}</h3>
      {post && <ul class="chirp-feed"><ChirpCard sim={sim} chirp={post} onOpen={onOpen} /></ul>}
      <p class="beef-mood">{sim.beef.mood()}. Answer by {sim.relations.when(b.at).replace(/^To/, 'to')}, or it counts as staying quiet.</p>
      <div class="beef-moves" role="group" aria-label="How you answer">
        {sim.beef.comebacks().map((m) => (
          <button key={m.id} class="beef-move" onClick={() => attempt(sim, sim.dispatch('answerBeef', { move: m.id }))}>
            <span class="beef-move-head"><span class="beef-move-name">{m.label}</span><span class="beef-move-hint">{m.hint}</span></span>
            {m.text && <span class="beef-move-text">{m.text}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
