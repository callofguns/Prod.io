import type { Simulation } from '../../sim/Simulation';
import { backgroundById } from '../../content/backgrounds';
import { courseById } from '../../content/learning';
import { SKILLS } from '../../content/skills';
import { gradeFor } from '../../content/quality';
import { useSimEvents } from '../hooks/useSim';
import { Facts } from '../components/Facts';
import { PlayerFace } from './industry/bits';
import { BRANDS } from '../../content/brands';
import { GEAR_SLOTS, GEAR_SLOT_NAMES } from '../../content/gear';

/** Who you are: background, skills (with progress to the next level) and courses. */
export function ProfileApp({ sim }: { sim: Simulation }) {
  useSimEvents(sim, ['skillsChanged', 'learningChanged', 'beatFinished', 'gearChanged', 'socialChanged', 'businessChanged']);
  const setup = sim.gear.setup();
  const site = sim.property.site();
  const { player, learning, studio } = sim.state;
  const best = studio.beats.reduce<number | null>((m, b) => (m === null || b.quality.score > m ? b.quality.score : m), null);

  return (
    <div class="app">
      <section class="profile-head">
        <PlayerFace look={player.look} size={56} />
        <div>
          <p class="profile-name">{player.alias}</p>
          <Facts class="row-sub" items={[player.name, backgroundById(player.background).name]} />
          <Facts class="row-sub" items={[`${studio.beats.length} beat${studio.beats.length === 1 ? '' : 's'}`, best !== null && `Best ${best} (${gradeFor(best).grade})`]} />
        </div>
      </section>

      <section>
        <h3 class="app-heading">Audience</h3>
        <p class="fridge-line">
          <span><strong>{sim.state.social.insta.followers.toLocaleString('en-US')}</strong> {BRANDS.social} followers</span>
          <span><strong>{sim.state.social.tube.subscribers.toLocaleString('en-US')}</strong> {BRANDS.video} subscribers</span>
        </p>
      </section>

      {site && (
        <section>
          <h3 class="app-heading">{sim.state.business.name}</h3>
          <Facts class="row-sub" items={[site.name, `Sound ${sim.property.sound()}`, sim.state.business.reviews.length > 0 && `${sim.bookings.stars().toFixed(1)} stars`, sim.state.business.staff.length > 0 && `Team of ${sim.state.business.staff.length}`]} />
        </section>
      )}

      <section>
        <h3 class="app-heading">Your gear</h3>
        <Facts class="row-sub" items={[`Beat quality ×${sim.gear.qualityFactor().toFixed(2)}`, `${Math.round(sim.gear.speedFactor() * 100)}% time per beat`]} />
        <ul class="rows">
          {GEAR_SLOTS.map((slot) => {
            const item = setup[slot];
            return (
              <li key={slot} class="row">
                <span class="row-main"><span class="row-title">{item ? item.name : 'None'}</span></span>
                <span class="row-time">{GEAR_SLOT_NAMES[slot]}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3 class="app-heading">Skills</h3>
        <ul class="rows">
          {SKILLS.map((s) => {
            const v = player.skills[s.id];
            return (
              <li key={s.id} class="row skill-row">
                <span class="row-main">
                  <span class="row-title">{s.name}</span>
                  <span class="skill-track" role="meter" aria-label={`${s.name} level`}
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(v)}>
                    <span style={{ width: `${Math.round(v)}%` }} />
                  </span>
                </span>
                <span class="skill-level">{Math.floor(v)}</span>
              </li>
            );
          })}
        </ul>
        <p class="app-empty">Skills rise more slowly the higher they get. Study at your computer to speed things up.</p>
      </section>

      {learning.courses.length > 0 && (
        <section>
          <h3 class="app-heading">Courses</h3>
          <ul class="rows">
            {learning.courses.map((c) => {
              const course = courseById(c.id)!;
              return (
                <li key={c.id} class="row">
                  <span class="row-main"><span class="row-title">{course.name}</span></span>
                  <span class="row-time">{c.sessionsDone >= course.sessions ? 'Completed' : `${c.sessionsDone}/${course.sessions}`}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
