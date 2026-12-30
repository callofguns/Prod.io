import { useState } from 'preact/hooks';
import type { LabelWorker } from '../../../sim/label';
import { LABEL_ROLES, ROSTER } from '../../../content/label';
import { Facts } from '../../components/Facts';
import { Level, count, money, type TabProps } from '../roomboss/parts';

/** The people who work for the label, and how many artists that lets you look after. */
export function TeamTab({ sim, run }: TabProps) {
  const { label } = sim;
  const { staff, applicants } = sim.state.label;
  const [asking, setAsking] = useState<number | null>(null);
  const skill = Math.floor(sim.state.player.skills.management);
  const next = ROSTER.management.find((m) => skill < m);
  const about = (w: LabelWorker) => (
    <span class="row-main">
      <span class="row-title">{w.name}</span>
      <Facts class="row-sub" items={[LABEL_ROLES[w.role].name, `Skill ${w.skill}`, `${money(w.wage)} a week`]} />
      <Level label={`${w.name}'s skill`} value={w.skill} />
      <span class="row-sub">{LABEL_ROLES[w.role].what}</span>
    </span>
  );
  return (
    <>
      <section>
        <h3 class="app-heading">Room for artists <span class="count">{label.roster().length} of {label.slots()}</span></h3>
        <p class="app-empty">Everyone you hire here lets you sign one more artist.{next !== undefined && ` So does a Management skill of ${next}. Yours is ${skill}.`}</p>
      </section>
      <section>
        <h3 class="app-heading">Your team</h3>
        {staff.length === 0 ? <p class="app-empty">Just you.</p> : (
          <ul class="rows">
            {staff.map((w) => {
              const owed = label.owed(w);
              return (
                <li key={w.id} class="rb-person">
                  <div class="row">
                    {about(w)}
                    {asking !== w.id && <button class="order quiet" onClick={() => setAsking(w.id)}>Let go</button>}
                  </div>
                  {asking === w.id && (
                    <div class="rb-ask">
                      <p class="app-empty">{owed > 0 ? `The label owes ${w.name} ${money(owed)} for the days since payday.` : `The label doesn't owe ${w.name} anything.`} Your artists stay, but you can sign one less.</p>
                      <div class="offer-actions">
                        <button class="ghost-button danger-link" onClick={() => { if (run(sim.dispatch('fireFromLabel', { workerId: w.id }))) setAsking(null); }}>{owed > 0 ? `Pay ${money(owed)} and let go` : 'Let go'}</button>
                        <button class="ghost-button" onClick={() => setAsking(null)}>Keep</button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {staff.length > 0 && <p class="app-empty">The label pays {count(staff.length, 'person', 'people')} on Mondays. If it can't, they quit.</p>}
      </section>
      <section>
        <h3 class="app-heading">Looking for work</h3>
        <ul class="rows">
          {applicants.map((w) => {
            const blocked = label.hireBlocker(w);
            return (
              <li key={w.id} class="row">
                {about(w)}
                {blocked ? <span class="row-sub sh-have">You have one</span> : <button class="order quiet" onClick={() => run(sim.dispatch('hireForLabel', { workerId: w.id }))}>Hire</button>}
              </li>
            );
          })}
        </ul>
        <p class="app-empty">New people apply every Monday. A more successful label gets better ones.</p>
      </section>
    </>
  );
}
