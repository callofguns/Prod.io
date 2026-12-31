import type { Simulation, System } from '../Simulation';
import type { Person } from '../industry';
import type { Show } from '../empire';

/** Your club on The Strip and the shows you plan. */
export class ClubSystem implements System {
  readonly id = 'club';
  constructor(private sim: Simulation) {}

  isMine(area: string): boolean {
    return this.sim.state.empire.club.lease?.site === area;
  }

  /** Today's show, until it's over. */
  tonight(): Show | null {
    return null;
  }

  nightBlocker(): string | null {
    return null;
  }

  /**
   * What the world shows: from early evening on a show day, who is on stage
   * and how full it is (0-1). Null when nothing is on where you are.
   */
  scene(): { act: Person | null; crowd: number } | null {
    return null;
  }
}
