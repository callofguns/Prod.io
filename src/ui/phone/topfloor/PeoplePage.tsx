import { DIRECTOR_IDS, DIRECTORS, type RuleId } from '../../../content/empire';
import { Facts } from '../../components/Facts';
import { usePhoneBack } from '../back';
import { useDetailScroll } from '../industry/bits';
import { Level, money } from '../roomboss/parts';
import type { Director } from '../../../sim/empire';
import { Choices, Confirm, empire, type PageProps } from './parts';

/** One director per company: who they are, and the rule they work by. */
export function PeoplePage({ sim, run, backTo, onBack }: PageProps) {
  const top = useDetailScroll();
  usePhoneBack(backTo, onBack);
  const s = empire(sim);
  const about = (d: Director) => (
    <span class="row-main">
      <span class="row-title">{d.name}</span>
      <Facts class="row-sub" items={[`Skill ${d.skill}`, `${money(d.wage)} a week`]} />
      <Level label={`${d.name}'s skill`} value={d.skill} />
    </span>
  );
  const roles = DIRECTOR_IDS.filter((r) => sim.directors.needed(r));
  return (
    <div class="app" ref={top}>
      <section>
        <p class="detail-title">Directors</p>
        <p class="app-empty">They do the daily work by the rule you give them. Better ones get more done. They are paid every Monday from the group's account.</p>
        {roles.length === 0 && <p class="app-empty sh-block">Start a company first. Then people apply to run it.</p>}
      </section>
      {roles.map((role) => {
        const def = DIRECTORS[role];
        const d = sim.directors.of(role);
        const rule = s.rules[role];
        const applicants = s.applicants.filter((a) => a.role === role);
        const owed = d ? sim.directors.owed(d) : 0;
        return (
          <section key={role}>
            <h3 class="app-heading">{def.name}</h3>
            <p class="app-empty">{def.what}</p>
            {d ? (
              <>
                <div class="row tf-flat">{about(d)}</div>
                <p class="silk tf-rule">{def.rule}</p>
                <Choices label={def.rule} class="sh-three" value={rule} onPick={(r: RuleId) => run(sim.dispatch('setDirectorRule', { role, rule: r }))} options={def.options.map((o) => ({ id: o.id as RuleId, name: '', sub: o.name }))} />
                <p class="app-empty">{def.options.find((o) => o.id === rule)!.what}.</p>
                <div class="tf-end"><Confirm label="Let go" text={owed > 0 ? `You owe ${d.name} ${money(owed)} for the days since payday. After that you do the work yourself.` : `You don't owe ${d.name} anything. After that you do the work yourself.`} yes={owed > 0 ? `Pay ${money(owed)} and let go` : 'Let go'} no="Keep" onYes={() => run(sim.dispatch('fireDirector', { directorId: d.id }))} /></div>
              </>
            ) : applicants.length === 0 ? <p class="app-empty sh-block">Nobody applied. New people come every Monday.</p> : (
              <ul class="rows">
                {applicants.map((a) => (
                  <li key={a.id} class="row">
                    {about(a)}
                    <button class="order quiet" disabled={!!sim.directors.hireBlocker(a)} onClick={() => run(sim.dispatch('hireDirector', { directorId: a.id }))}>Hire</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
