import type { Simulation, System } from '../Simulation';
import { fail, type CommandResult } from '../core/commands';
import { formatMoney } from '../core/money';
import { formatClock, toCalendar } from '../core/time';
import { AREAS, DISTRICTS, DISTRICT_ORDER, DOORS, districtInText, TRANSIT, type DistrictId } from '../../content/city';
import { SITES, type SiteId } from '../../content/business';
import { CLUBS, FESTIVAL, GROUP, NIGHT, type ClubId } from '../../content/empire';
import { NEEDS } from '../../content/living';
import { BRANDS } from '../../content/brands';
import { SESSION, SIT_IN } from '../../content/sessions';
import type { SleepPlan } from './ActivitySystem';
import type { Meal } from './HomeSystem';

const TITLES: Record<string, string> = {
  bed: 'Bed',
  fridge: 'Fridge',
  stove: 'Stove',
  computer: 'Computer',
  door: 'Front door',
  exit: 'Door',
  homeDoor: 'Your building',
  busStop: 'Bus stop',
  toMidtown: 'Road to Midtown',
  toEastside: 'Road to Eastside',
  toArts: 'Road to the Arts District',
  groceryCounter: 'Checkout',
  cafeCounter: 'Counter',
  gearCounter: 'Sales counter',
  studioDesk: 'Front desk',
  lounge: 'Lounge',
  guest: 'Your session',
  realtyCounter: 'Front desk',
  workstation: 'Workstation',
  officeDesk: 'Your desk',
  sofa: 'Couch',
  toDowntown: 'Road to Downtown',
  toStrip: 'Road to The Strip',
  empireDesk: 'Your desk',
  clubDesk: 'Back office',
  stage: 'Stage',
  pier: 'The old pier',
};

export interface ActionOption {
  id: string;
  label: string;
  detail?: string;
  /** Present when the action can't be used right now, explaining why. */
  disabled?: string;
}

interface Def {
  label: string;
  detail?: string;
  check: () => string | null;
  run: () => CommandResult;
}

/**
 * What the player can do with each object in the world. The view asks for the
 * options when the player presses E, then performs one by id.
 */
export class ActionSystem implements System {
  readonly id = 'actions';

  constructor(private sim: Simulation) {
    sim.handle('performAction', ({ objectId, actionId }) => {
      const def = this.defs(objectId)[actionId];
      if (!def) return fail(`Nothing called ${actionId} on ${objectId}`);
      const blocked = def.check();
      if (blocked) return fail(blocked);
      return def.run();
    });
  }

  list(objectId: string): ActionOption[] {
    return Object.entries(this.defs(objectId)).map(([id, d]) => {
      const disabled = d.check();
      return { id, label: d.label, detail: d.detail, ...(disabled ? { disabled } : {}) };
    });
  }

  private defs(objectId: string): Record<string, Def> {
    const sim = this.sim;
    const fridge = sim.state.home.fridge;
    const free = () => (sim.activity.isBusy() ? 'You are busy.' : null);
    const awake = () => (sim.state.needs.energy >= NEEDS.wideAwake ? "You're wide awake." : null);
    const sleep = (plan: SleepPlan): Def['run'] => () => sim.dispatch('startSleep', { plan });
    const meal = (m: Meal): Pick<Def, 'check' | 'run'> => ({ check: () => sim.home.blocker(m), run: () => sim.dispatch('eat', { meal: m }) });

    switch (objectId) {
      case 'bed':
        return {
          until7: { label: 'Sleep until 7:00', check: awake, run: sleep({ kind: 'until', hour: 7 }) },
          until9: { label: 'Sleep until 9:00', check: awake, run: sleep({ kind: 'until', hour: 9 }) },
          eight: { label: 'Sleep 8 hours', check: awake, run: sleep({ kind: 'for', minutes: 8 * 60 }) },
          nap: { label: 'Nap 2 hours', check: awake, run: sleep({ kind: 'for', minutes: 2 * 60 }) },
        };
      case 'fridge':
        return {
          takeout: { label: 'Eat takeout', detail: `${fridge.takeout} in the fridge, 20 min`, ...meal('takeout') },
          snack: { label: 'Grab a snack', detail: `Uses 1 of ${fridge.groceries} grocery portions, 10 min`, ...meal('snack') },
          energyDrink: { label: 'Drink an energy drink', detail: `${fridge.energyDrinks} left, +25 energy`, ...meal('energyDrink') },
        };
      case 'stove':
        return {
          cook: { label: 'Cook a meal', detail: `Uses 1 of ${fridge.groceries} grocery portions, 30 min`, ...meal('cook') },
        };
      case 'computer':
      case 'workstation':
        return {
          produce: {
            label: sim.state.studio.draft ? 'Keep working on your beat' : 'Make a beat',
            detail: `${sim.state.studio.beats.length} finished beat${sim.state.studio.beats.length === 1 ? '' : 's'} in your library`,
            check: () => sim.studio.blocker(),
            run: () => {
              sim.events.emit('studioRequested', {});
              return { ok: true };
            },
          },
          study: {
            label: 'Study',
            detail: `Free ${BRANDS.video} tutorials or ${BRANDS.courses} courses`,
            check: () => (sim.activity.isBusy() ? 'You are busy.' : null),
            run: () => {
              sim.events.emit('learnRequested', {});
              return { ok: true };
            },
          },
        };
      case 'door':
        return { leave: { label: 'Go outside', detail: `${DISTRICTS.eastside.name} street`, check: free, run: () => sim.city.leave() } };
      case 'exit':
        return { leave: { label: 'Go outside', check: free, run: () => sim.city.leave() } };
      case 'homeDoor':
        return { enter: { label: 'Go home', detail: 'Your studio apartment', check: free, run: () => sim.city.enter('apartment') } };
      case 'groceryDoor':
      case 'gearStoreDoor':
      case 'cafeDoor':
      case 'studioDoor':
      case 'realtyDoor': {
        const area = DOORS[objectId]!;
        return {
          enter: {
            label: `Go into ${AREAS[area].name}`,
            detail: `Open ${sim.city.hoursLabel(area)}`,
            check: () => free() ?? sim.city.enterBlocker(area),
            run: () => sim.city.enter(area),
          },
        };
      }
      case 'dockDoor':
      case 'brickhouseDoor':
      case 'foundryDoor': {
        const site = SITES[DOORS[objectId] as SiteId];
        return {
          enter: {
            label: sim.property.isMine(site.id) ? `Go into ${sim.state.business.name}` : `Go into ${site.name}`,
            detail: sim.property.isMine(site.id) ? site.name : `For rent, ${formatMoney(site.rent)} a week`,
            check: () => free() ?? sim.city.enterBlocker(site.id),
            run: () => sim.city.enter(site.id),
          },
        };
      }
      case 'officeDoor': {
        const mine = sim.empire.hasOffice();
        return {
          enter: {
            label: mine ? `Go up to ${sim.state.empire.name}` : `Go into ${BRANDS.tower}`,
            detail: mine ? `Your floor in ${BRANDS.tower}` : `Office for rent, ${formatMoney(GROUP.rent)} a week`,
            check: () => free() ?? sim.city.enterBlocker('office'),
            run: () => sim.city.enter('office'),
          },
          ...(mine ? {} : { rent: { label: 'Rent the office', detail: 'Open a headquarters for your companies', check: free, run: () => this.openEmpire('group') } }),
        };
      }
      case 'backRoomDoor':
      case 'velvetDoor':
      case 'grandDoor': {
        const club = CLUBS[DOORS[objectId] as ClubId];
        const mine = sim.club.isMine(club.id);
        return {
          enter: {
            label: mine ? `Go into ${sim.state.empire.club.name}` : `Go into ${club.name}`,
            detail: mine ? club.name : `${club.capacity.toLocaleString('en-US')} people, for rent or for sale`,
            check: () => free() ?? sim.city.enterBlocker(club.id),
            run: () => sim.city.enter(club.id),
          },
          ...(mine ? {} : { terms: { label: 'See the terms', detail: `Rent ${formatMoney(club.rent)} a week, or buy it`, check: free, run: () => this.openEmpire('club') } }),
        };
      }
      case 'empireDesk':
        return { manage: { label: 'Run your companies', detail: `Money, people and problems in ${BRANDS.empireApp}`, check: free, run: () => this.openEmpire('group') } };
      case 'clubDesk':
        return { manage: { label: 'Run your club', detail: `Shows, upgrades and money in ${BRANDS.empireApp}`, check: free, run: () => this.openEmpire('club') } };
      case 'stage':
      case 'pier': {
        const show = sim.club.tonight();
        const here = show && show.festival === (objectId === 'pier') ? show : null;
        if (!here) return objectId === 'pier' ? { look: { label: 'Look at the water', detail: `Room for a festival like ${FESTIVAL.name}, one day`, check: free, run: () => { sim.needs.change({ mood: 1 }); sim.clock.skip(10); return { ok: true }; } } } : {};
        return {
          night: {
            label: here.festival ? 'Go backstage' : 'Run the show',
            detail: `${here.acts[0]!.name}, about ${NIGHT.hours} hours`,
            check: () => sim.club.nightBlocker(),
            run: () => {
              sim.events.emit('nightRequested', {});
              return { ok: true };
            },
          },
        };
      }
      case 'busStop':
        return Object.fromEntries(DISTRICT_ORDER.filter((d) => d !== sim.city.district()).map((to) => {
          const q = sim.city.quote(to, 'bus');
          return [to, {
            label: `Bus to ${districtInText(to)}`,
            detail: 'error' in q ? undefined : `${formatMoney(q.price)}, next bus in ${sim.city.nextBus()} min, about ${q.minutes} min total`,
            check: () => ('error' in q ? q.error : null),
            run: () => sim.dispatch('travel', { to, mode: 'bus' }),
          }];
        }));
      case 'toMidtown':
      case 'toEastside':
      case 'toArts':
      case 'toDowntown':
      case 'toStrip': {
        const to = objectId.slice(2).toLowerCase() as DistrictId;
        return {
          walk: {
            label: `Walk to ${districtInText(to)}`,
            detail: `${TRANSIT.walk.minutes} min, free, a little tiring`,
            check: () => free() ?? (sim.state.needs.energy < 10 ? 'Too tired to walk that far.' : null),
            run: () => sim.dispatch('travel', { to, mode: 'walk' }),
          },
        };
      }
      case 'groceryCounter':
      case 'cafeCounter': {
        const shop = objectId === 'groceryCounter' ? 'grocery' : 'cafe';
        return Object.fromEntries(sim.city.items(shop).map((item) => [item.id, {
          label: `${item.name}, ${formatMoney(item.price)}`,
          detail: item.detail,
          check: () => free() ?? (sim.state.player.cash < item.price ? 'Not enough money.' : null),
          run: () => sim.dispatch('buyShopItem', { shop, itemId: item.id }),
        }]));
      }
      case 'gearCounter':
        return {
          browse: {
            label: 'Browse gear',
            detail: 'Computers, headphones, speakers, keyboards',
            check: free,
            run: () => {
              sim.events.emit('shopRequested', { shop: 'gear' });
              return { ok: true };
            },
          },
        };
      case 'realtyCounter':
        return {
          browse: {
            label: sim.property.site() ? 'Move, buy or leave' : 'See studios for rent',
            detail: 'Three buildings, rent or buy',
            check: free,
            run: () => {
              sim.events.emit('shopRequested', { shop: 'realty' });
              return { ok: true };
            },
          },
        };
      case 'officeDesk':
        return {
          manage: {
            label: 'Run your studio',
            detail: `Bookings, prices and staff in ${BRANDS.studioApp}`,
            check: free,
            run: () => {
              sim.events.emit('studioAppRequested', {});
              return { ok: true };
            },
          },
          label: {
            label: sim.label.active() ? `Run ${sim.state.label.name}` : 'Start a record label',
            detail: sim.label.active() ? `Artists, releases and money in ${BRANDS.labelApp}` : 'Sign artists and put out their songs',
            check: free,
            run: () => {
              sim.events.emit('labelAppRequested', {});
              return { ok: true };
            },
          },
        };
      case 'sofa':
        return { nap: { label: 'Nap 2 hours', check: awake, run: sleep({ kind: 'for', minutes: 2 * 60 }) } };
      case 'client0':
      case 'client1':
      case 'client2': {
        const c = sim.bookings.inRooms().find((x) => x.booking.room === Number(objectId.at(-1)));
        if (!c) return {};
        const engineer = sim.bookings.worker(c.booking.workerId);
        const until = formatClock(toCalendar(c.booking.start + c.booking.hours * 60));
        return {
          run: {
            label: engineer ? 'Take over the session' : 'Run the session',
            detail: engineer ? `${engineer.name} has it covered until ${until}` : `Until ${until}, ${formatMoney(c.booking.rate * c.booking.hours)}`,
            check: () => sim.bookings.runBlocker(c.booking),
            run: () => sim.dispatch('runBooking', { bookingId: c.booking.id }),
          },
        };
      }
      case 'guest': {
        const p = sim.sessions.guest();
        const b = sim.sessions.here();
        if (!p || !b) return {};
        if (b.meeting) {
          return {
            meet: {
              label: 'Sit down and talk',
              detail: sim.label.contractWith(p.id) ? 'About a new contract, 1 hour' : `About signing to ${sim.state.label.name}, 1 hour`,
              check: () => sim.scouting.startBlocker(b),
              run: () => {
                sim.events.emit('meetingRequested', {});
                return { ok: true };
              },
            },
            cancel: { label: 'Send them home', detail: `${p.name} won't like it`, check: free, run: () => sim.dispatch('cancelSession', { bookingId: b.id }) },
          };
        }
        return {
          start: {
            label: 'Start the session',
            detail: `With ${p.name}, about ${SESSION.hours} hours`,
            check: () => sim.sessions.startBlocker(),
            run: () => {
              sim.events.emit('sessionRequested', {});
              return { ok: true };
            },
          },
          cancel: { label: 'Call it off', detail: `${p.name} won't like it`, check: free, run: () => sim.dispatch('cancelSession', { bookingId: b.id }) },
        };
      }
      case 'lounge': {
        const p = sim.relations.lounge();
        return {
          hi: {
            label: p ? `Talk to ${p.name}` : 'Look around',
            detail: p ? 'Introduce yourself, 15 min' : 'Artists come by in the afternoon',
            check: () => free() ?? (!p ? 'Nobody is around.' : sim.relations.find(p.id)?.met ? 'You already know each other. Write to them.' : null),
            run: () => sim.dispatch('sayHi', {}),
          },
        };
      }
      case 'studioDesk':
        return {
          watch: {
            label: `Sit in on a session, ${formatMoney(SIT_IN.price)}`,
            detail: `Watch the engineer for ${SIT_IN.minutes} min, better Vocal Engineering`,
            check: () => free() ?? (sim.state.player.cash < SIT_IN.price ? 'Not enough money.' : sim.state.needs.energy < 15 ? 'Too tired to pay attention.' : null),
            run: () => sim.sessions.sitIn(),
          },
        };
      default:
        return {};
    }
  }

  private openEmpire(tab: 'group' | 'club'): CommandResult {
    this.sim.events.emit('empireAppRequested', { tab });
    return { ok: true };
  }

  /** Display name for an object's menu. */
  title(objectId: string): string {
    const area = DOORS[objectId];
    if (area) return AREAS[area].name;
    const client = objectId.startsWith('client') && this.sim.bookings.inRooms().find((c) => c.booking.room === Number(objectId.at(-1)));
    if (client) return client.person.name;
    const who = objectId === 'guest' ? this.sim.sessions.guest() : objectId === 'lounge' ? this.sim.relations.lounge() : null;
    if (who) return who.name;
    return TITLES[objectId] ?? objectId;
  }
}
