import { EventBus } from './core/events';
import type { CommandHandler, CommandResult, SimCommandName, SimCommands } from './core/commands';
import { fail } from './core/commands';
import type { GameState } from './core/state';
import { ClockSystem } from './systems/ClockSystem';
import { EconomySystem } from './systems/EconomySystem';
import { PlayerSystem } from './systems/PlayerSystem';
import { DebugSystem } from './systems/DebugSystem';
import { MessageSystem } from './systems/MessageSystem';
import { NeedsSystem } from './systems/NeedsSystem';
import { ActivitySystem } from './systems/ActivitySystem';
import { HomeSystem } from './systems/HomeSystem';
import { BillsSystem } from './systems/BillsSystem';
import { ActionSystem } from './systems/ActionSystem';
import { StudioSystem } from './systems/StudioSystem';
import { SkillSystem } from './systems/SkillSystem';
import { TrendSystem } from './systems/TrendSystem';
import { BeatHubSystem } from './systems/BeatHubSystem';
import { CitySystem } from './systems/CitySystem';
import { GearSystem } from './systems/GearSystem';
import { LoopSystem } from './systems/LoopSystem';
import { SocialSystem } from './systems/SocialSystem';
import { IndustrySystem } from './systems/IndustrySystem';
import { CatalogSystem } from './systems/CatalogSystem';
import { RelationSystem } from './systems/RelationSystem';
import { SessionSystem } from './systems/SessionSystem';
import { ReleaseSystem } from './systems/ReleaseSystem';
import { BeefSystem } from './systems/BeefSystem';
import { PropertySystem } from './systems/PropertySystem';
import { BookingSystem } from './systems/BookingSystem';
import { LabelSystem } from './systems/LabelSystem';
import { ScoutSystem } from './systems/ScoutSystem';
import { PackSystem } from './systems/PackSystem';
import { EmpireSystem } from './systems/EmpireSystem';
import { ClubSystem } from './systems/ClubSystem';
import { DistroSystem } from './systems/DistroSystem';
import { PublishingSystem } from './systems/PublishingSystem';
import { ManagementSystem } from './systems/ManagementSystem';
import { DirectorSystem } from './systems/DirectorSystem';

/** A system owns one slice of the game rules. */
export interface System {
  readonly id: string;
}

/**
 * The simulation root. Holds the state, the event bus, the command registry
 * and all systems. It has no knowledge of Phaser or the DOM.
 */
export class Simulation {
  readonly events = new EventBus();
  private handlers: { [K in SimCommandName]?: CommandHandler<K> } = {};

  readonly clock: ClockSystem;
  readonly economy: EconomySystem;
  readonly player: PlayerSystem;
  readonly messages: MessageSystem;
  readonly needs: NeedsSystem;
  readonly activity: ActivitySystem;
  readonly home: HomeSystem;
  readonly bills: BillsSystem;
  readonly actions: ActionSystem;
  readonly studio: StudioSystem;
  readonly skills: SkillSystem;
  readonly trends: TrendSystem;
  readonly beathub: BeatHubSystem;
  readonly city: CitySystem;
  readonly gear: GearSystem;
  readonly loops: LoopSystem;
  readonly social: SocialSystem;
  readonly industry: IndustrySystem;
  readonly catalog: CatalogSystem;
  readonly relations: RelationSystem;
  readonly sessions: SessionSystem;
  readonly releases: ReleaseSystem;
  readonly beef: BeefSystem;
  readonly property: PropertySystem;
  readonly bookings: BookingSystem;
  readonly packs: PackSystem;
  readonly label: LabelSystem;
  readonly scouting: ScoutSystem;
  readonly empire: EmpireSystem;
  readonly distro: DistroSystem;
  readonly publishing: PublishingSystem;
  readonly mgmt: ManagementSystem;
  readonly club: ClubSystem;
  readonly directors: DirectorSystem;

  constructor(public state: GameState) {
    this.clock = new ClockSystem(this);
    this.economy = new EconomySystem(this);
    this.player = new PlayerSystem(this);
    this.messages = new MessageSystem(this);
    this.needs = new NeedsSystem(this);
    this.activity = new ActivitySystem(this);
    this.home = new HomeSystem(this);
    this.bills = new BillsSystem(this);
    this.actions = new ActionSystem(this);
    this.studio = new StudioSystem(this);
    this.skills = new SkillSystem(this);
    this.trends = new TrendSystem(this);
    this.beathub = new BeatHubSystem(this);
    this.city = new CitySystem(this);
    this.gear = new GearSystem(this);
    this.loops = new LoopSystem(this);
    this.social = new SocialSystem(this);
    this.industry = new IndustrySystem(this);
    this.catalog = new CatalogSystem(this); // after the industry: counts the streams it just added
    this.relations = new RelationSystem(this);
    this.sessions = new SessionSystem(this);
    this.releases = new ReleaseSystem(this); // after the catalog: a new song starts counting tomorrow
    this.beef = new BeefSystem(this);
    this.property = new PropertySystem(this);
    this.bookings = new BookingSystem(this); // after the property: rent goes out before wages
    this.packs = new PackSystem(this);
    this.label = new LabelSystem(this); // after the catalog and the property: counts new streams, knows if you have a studio
    this.scouting = new ScoutSystem(this);
    this.empire = new EmpireSystem(this);
    this.distro = new DistroSystem(this);
    this.publishing = new PublishingSystem(this);
    this.mgmt = new ManagementSystem(this);
    this.club = new ClubSystem(this);
    this.directors = new DirectorSystem(this); // last: works with what everyone else just did
    new DebugSystem(this);
  }

  handle<K extends SimCommandName>(name: K, handler: CommandHandler<K>): void {
    if (this.handlers[name]) throw new Error(`Command "${name}" already has a handler`);
    (this.handlers as Record<K, CommandHandler<K>>)[name] = handler;
  }

  dispatch<K extends SimCommandName>(name: K, payload: SimCommands[K]): CommandResult {
    const handler = this.handlers[name] as CommandHandler<K> | undefined;
    if (!handler) return fail(`No handler for command "${name}"`);
    return handler(payload);
  }

  /** Advance the simulation by real elapsed milliseconds. */
  update(realMs: number): void {
    this.clock.advance(realMs);
  }
}
