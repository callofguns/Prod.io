import { useState } from 'preact/hooks';
import type { Simulation } from '../../sim/Simulation';
import type { SocialPost } from '../../sim/core/state';
import { INSTASNAP } from '../../content/social';
import { formatMoney } from '../../sim/core/money';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR } from '../../sim/core/time';
import { useSimEvents } from '../hooks/useSim';
import { Facts } from '../components/Facts';
import { PlayerFace } from './industry/bits';

export const compact = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.0', '')}M` : n >= 10_000 ? `${(n / 1000).toFixed(1).replace('.0', '')}K` : n.toLocaleString('en-US');

export const ago = (minute: number, now: number) => {
  const m = now - minute;
  if (m < MINUTES_PER_HOUR) return `${Math.max(1, m)} min ago`;
  if (m < MINUTES_PER_DAY) return `${Math.floor(m / MINUTES_PER_HOUR)} h ago`;
  return `${Math.floor(m / MINUTES_PER_DAY)} d ago`;
};

type Run = (r: { ok: true } | { ok: false; error: string }) => boolean;

function PostCard({ sim, post, run }: { sim: Simulation; post: SocialPost; run: Run }) {
  const [boosting, setBoosting] = useState(false);
  const now = sim.state.clock.totalMinutes;
  const beat = sim.state.studio.beats.find((b) => b.id === post.beatId);
  const boostActive = !!post.boost && post.boost.until > now;
  const paidReach = post.paid.reach + post.boostDone.reach;
  return (
    <li class="snap-post">
      {beat && <span class={`grade grade-${beat.quality.grade} mini`} aria-label={`Grade ${beat.quality.grade}`}>{beat.quality.grade}</span>}
      <div class="snap-body">
        <p class="row-title">{beat?.title ?? 'Beat'} <span class="row-time">{ago(post.at, now)}</span></p>
        <Facts class="row-sub" items={[`${compact(post.reach + paidReach)} reached`, `${compact(post.likes)} likes`]} />
        <Facts class="row-sub" items={[`+${post.follows + post.boostDone.follows} followers`, `${post.clicks + post.boostDone.clicks} link taps`]} />
        {post.paid.spent > 0 && (
          <Facts class="row-sub" items={[boostActive ? 'Boost running' : 'Boosted', `${formatMoney(post.paid.spent).replace('.00', '')} spent`]} />
        )}
        {!boostActive && !boosting && <button class="link-button" onClick={() => setBoosting(true)}>Boost post</button>}
        {boosting && (
          <div class="loan-amounts">
            {INSTASNAP.boosts.map((b, i) => (
              <button key={i} class="order" onClick={() => { if (run(sim.dispatch('boostPost', { postId: post.id, tier: i }))) setBoosting(false); }}>
                {formatMoney(b.price).replace('.00', '')} for {b.days} days
              </button>
            ))}
            <button class="link-button" onClick={() => setBoosting(false)}>Cancel</button>
          </div>
        )}
      </div>
    </li>
  );
}

/** InstaSnap: post beat snippets, watch them spread, pay to boost them. */
export function InstaSnapApp({ sim, onError }: { sim: Simulation; onError: (msg: string) => void }) {
  useSimEvents(sim, ['socialChanged', 'cashChanged', 'beatFinished', 'hour']);
  const [picking, setPicking] = useState(false);
  const { insta } = sim.state.social;
  const run: Run = (r) => {
    if (!r.ok) onError(r.error);
    return r.ok;
  };
  const beats = [...sim.state.studio.beats].reverse();
  const posts = [...insta.posts].reverse();
  const alias = sim.state.player.alias;

  return (
    <div class="app">
      <section class="snap-profile">
        <PlayerFace look={sim.state.player.look} size={56} />
        <div>
          <p class="snap-handle">@{alias.toLowerCase().replace(/[^a-z0-9_.]/g, '')}</p>
          <Facts class="row-sub" items={[<><strong>{compact(insta.followers)}</strong> followers</>, <><strong>{insta.posts.length}</strong> post{insta.posts.length === 1 ? '' : 's'}</>]} />
        </div>
      </section>

      {!picking ? (
        <button data-tut="snap-new" class="order wide-order" onClick={() => setPicking(true)} disabled={beats.length === 0}>
          {beats.length === 0 ? 'Make a beat to post a snippet' : 'New snippet post'}
        </button>
      ) : (
        <section>
          <h3 class="app-heading">Post a snippet of… <button class="link-button" onClick={() => setPicking(false)}>Cancel</button></h3>
          <ul class="rows">
            {beats.slice(0, 12).map((b) => (
              <li key={b.id} class="row">
                <span class={`grade grade-${b.quality.grade} mini`}>{b.quality.grade}</span>
                <span class="row-main">
                  <span class="row-title">{b.title}</span>
                  <Facts class="row-sub" items={[`Score ${b.quality.score}`, insta.posts.some((p) => p.beatId === b.id) && 'Posted before']} />
                </span>
                <button data-tut="snap-post" class="order" onClick={() => { if (run(sim.dispatch('postSnippet', { beatId: b.id }))) setPicking(false); }}>Post</button>
              </li>
            ))}
          </ul>
          <p class="app-empty">Takes {INSTASNAP.postMinutes} minutes. Better beats reach more people. More than one post a day reaches fewer.</p>
        </section>
      )}

      <section>
        <h3 class="app-heading">Your posts</h3>
        {posts.length === 0 ? <p class="app-empty">No posts yet. Snippets bring listeners to your BeatHub store through the link in your bio.</p> : (
          <ul class="snap-feed">{posts.slice(0, 20).map((p) => <PostCard key={p.id} sim={sim} post={p} run={run} />)}</ul>
        )}
      </section>
    </div>
  );
}
