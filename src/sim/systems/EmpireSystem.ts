import type { Simulation, System } from '../Simulation';

/** Your group: the headquarters and its account. */
export class EmpireSystem implements System {
  readonly id = 'empire';
  constructor(private sim: Simulation) {}

  active(): boolean {
    return this.sim.state.empire.foundedDay !== null;
  }
}
