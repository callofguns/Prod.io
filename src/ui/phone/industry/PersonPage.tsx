import type { Simulation } from '../../../sim/Simulation';
import { PLAYER_ID, short, type Person, type Song } from '../../../sim/industry';
import { INDUSTRY, LANDMARKS, STAGE_NAMES, TRAIT_NAMES } from '../../../content/industry';
import { GENRES } from '../../../content/music';
import { useSimEvents } from '../../hooks/useSim';
import { Cover, Face, useDetailScroll } from './bits';
import { ChirpCard } from './ChirpCard';
import { Facts } from '../../components/Facts';
import { Icon } from '../../components/Icon';
import { usePhoneBack } from '../back';

const ROLE_NAMES = { rapper: 'Rapper', singer: 'Singer', producer: 'Producer' } as const;

function monthChange(p: Person): number | null {
  const then = p.history.at(-5);
  if (then === undefined) return null;
  const pct = Math.round((INDUSTRY.listeners(p.fame) / INDUSTRY.listeners(then) - 1) * 100);
  return pct === 0 ? null : pct;
}

function songRole(song: Song, p: Person, sim: Simulation): string {
  const lead = sim.industry.person(song.artistId)?.name;
  if (song.artistId === p.id) return song.featId ? `with ${sim.industry.person(song.featId)?.name}` : 'Lead';
  return song.featId === p.id ? `Featured on ${lead}` : `Produced for ${lead}`;
}

/** Everything public about an artist or producer. Shared by Streamly and Chirp. */
export function PersonPage({ sim, personId, backTo, onBack, onOpen }: {
  sim: Simulation; personId: number; backTo: string; onBack: () => void; onOpen: (id: number) => void;
}) {
  useSimEvents(sim, ['industryChanged', 'hour', 'beatSold']);
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const p = sim.industry.person(personId);
  if (!p) return <div class="app" ref={top}><p class="app-empty">This account is gone.</p></div>;

  const follows = sim.industry.follows(p.id);
  const songs = sim.industry.songsOf(p.id);
  const posts = sim.industry.postsBy(p.id).slice(0, 5);
  const bought = sim.industry.purchases(p.id);
  const feud = sim.industry.feudOf(p.id);
  const bio = LANDMARKS.find((l) => l.name === p.name && p.landmark)?.bio;
  const change = monthChange(p);

  return (
    <div class="app" ref={top}>
      <section class="ind-hero">
        <Face person={p} size={64} />
        <div class="ind-hero-text">
          <h3 class="ind-name">{p.name}</h3>
          <Facts class="ind-meta" items={[`${GENRES[p.genre].name} ${ROLE_NAMES[p.role].toLowerCase()}`, TRAIT_NAMES[p.trait]]} />
          <p class="ind-meta"><span class={`ind-stage ${p.stage}`}>{STAGE_NAMES[p.stage]}</span> {p.active ? sim.industry.labelName(p) : 'Retired'}</p>
        </div>
        <button class={follows ? 'ghost-button' : 'order'} aria-pressed={follows}
          onClick={() => sim.dispatch('followPerson', { personId: p.id, follow: !follows })}>{follows ? 'Following' : 'Follow'}</button>
      </section>

      <p class="ind-listeners"><strong>{short(sim.industry.listeners(p))}</strong> monthly listeners{change !== null && <span class={`ind-move ${change > 0 ? 'up' : 'down'}`} aria-label={`${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} percent this month`}><Icon name={change > 0 ? 'up' : 'down'} scale={1} />{Math.abs(change)}%</span>}</p>
      {bio && <p class="ind-bio">{bio}</p>}
      {bought > 0 && <p class="ind-note">Bought {bought} beat{bought === 1 ? '' : 's'} from you.</p>}
      {feud && <p class="ind-note feud">Beef with <button class="link-button" onClick={() => onOpen(feud.id)}>{feud.name}</button></p>}

      <section>
        <h3 class="app-heading">{p.role === 'producer' ? 'Produced lately' : 'Songs'}</h3>
        {songs.length === 0 ? <p class="app-empty">Nothing out in the last few months.</p> : (
          <ul class="ind-list">
            {songs.slice(0, 8).map((song) => {
              const rank = sim.industry.rankOf(song.id);
              return (
                <li key={song.id} class="ind-row">
                  <Cover song={song} />
                  <span class="ind-main"><span class="ind-title">{song.title}</span><span class="ind-sub">{songRole(song, p, sim)}</span>{song.producerId === PLAYER_ID && <span class="ind-sub bee-new">Your beat</span>}</span>
                  <span class="ind-end"><span>{short(song.streams)}</span>{rank && <span class="ind-rank-tag">#{rank}</span>}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {posts.length > 0 && (
        <section>
          <h3 class="app-heading">On Chirp</h3>
          <ul class="chirp-feed">{posts.map((c) => <ChirpCard key={c.id} sim={sim} chirp={c} />)}</ul>
        </section>
      )}
    </div>
  );
}
